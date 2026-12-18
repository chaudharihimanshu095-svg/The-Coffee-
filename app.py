from datetime import date, datetime, timedelta
from functools import wraps
import random
import re

from flask import Flask, jsonify, redirect, render_template, request, session, url_for
from flask_bcrypt import Bcrypt
from mysql.connector import Error as MySQLError

from config import Config
from db import db_cursor, execute, init_db, query_all, query_one, serialize_row

app = Flask(__name__)
app.config.from_object(Config)
app.permanent_session_lifetime = timedelta(days=7)

bcrypt = Bcrypt(app)

PHONE_RE = re.compile(r"^[6-9]\d{9}$")
EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
NAME_RE = re.compile(r"^[A-Za-z .'-]{2,120}$")
ALLOWED_ORDER_TYPES = {"Home Delivery", "Takeaway", "Dine-in"}
ALLOWED_PAYMENT_METHODS = {"Cash", "Online (UPI)", "Online (Card)"}

# Attempt automatic schema + seed initialization on startup
_db_ready, _db_status = init_db()
if not _db_ready:
    print(f"[DB INIT WARNING] {_db_status}")


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def current_user():
    """Return the logged-in user row (without password_hash), or None."""
    user_id = session.get("user_id")
    if not user_id:
        return None
    return query_one(
        "SELECT id, full_name, email, phone, address, created_at FROM users WHERE id = %s",
        (user_id,),
    )


def login_required_api(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        user = current_user()
        if not user:
            return jsonify({"error": "Authentication required. Please log in."}), 401
        return fn(user, *args, **kwargs)

    return wrapper


def generate_code(prefix: str) -> str:
    """Generate a readable booking/order reference code."""
    return f"{prefix}{random.randint(1000, 9999)}"


def calculate_coupon_discount(code: str, subtotal: float) -> tuple[bool, float, str | None, str]:
    """Validate coupon code against MySQL and compute discount amount."""
    normalized = (code or "").strip().upper()
    if not normalized:
        return False, 0.0, None, "Please enter a coupon code."

    coupon = query_one(
        "SELECT code, discount_type, discount_value, max_discount, min_order, description FROM coupons WHERE code = %s AND is_active = 1",
        (normalized,),
    )
    if not coupon:
        return False, 0.0, None, "Invalid or expired coupon code."

    min_order = float(coupon["min_order"] or 0)
    if subtotal < min_order:
        return False, 0.0, None, f"Minimum order of ₹{int(min_order)} required for {normalized}."

    val = float(coupon["discount_value"])
    if coupon["discount_type"] == "percent":
        discount = round(subtotal * (val / 100.0), 2)
        if coupon["max_discount"] is not None:
            discount = min(discount, float(coupon["max_discount"]))
    else:
        discount = min(val, subtotal)

    discount = round(max(0.0, discount), 2)
    return True, discount, normalized, f"Coupon {normalized} applied! You save ₹{int(round(discount))}."


@app.errorhandler(MySQLError)
def handle_mysql_error(exc):
    return jsonify({
        "error": "Database connection failed. Check MySQL service and .env credentials.",
        "details": str(exc),
    }), 503


# ---------------------------------------------------------------------------
# Page Routes
# ---------------------------------------------------------------------------

@app.route("/")
def home():
    return render_template("index.html")


@app.route("/login")
@app.route("/login.html")
def login_page():
    if session.get("user_id"):
        return redirect(url_for("profile_page"))
    return render_template("login.html")


@app.route("/signup")
@app.route("/signup.html")
def signup_page():
    if session.get("user_id"):
        return redirect(url_for("profile_page"))
    return render_template("signup.html")


@app.route("/profile")
@app.route("/profile.html")
def profile_page():
    if not session.get("user_id"):
        return redirect(url_for("login_page"))
    return render_template("profile.html")


@app.route("/logout")
def logout_page():
    session.clear()
    return redirect(url_for("home"))


# ---------------------------------------------------------------------------
# Health Check
# ---------------------------------------------------------------------------

@app.get("/api/health")
def api_health():
    ok, msg = init_db()
    status_code = 200 if ok else 503
    return jsonify({"ok": ok, "message": msg}), status_code


# ---------------------------------------------------------------------------
# Authentication API
# ---------------------------------------------------------------------------

@app.post("/api/auth/signup")
def api_signup():
    data = request.get_json(silent=True) or {}
    full_name = (data.get("full_name") or "").strip()
    email = (data.get("email") or "").strip().lower()
    phone = re.sub(r"\D", "", (data.get("phone") or ""))
    password = data.get("password") or ""

    if not NAME_RE.match(full_name):
        return jsonify({"error": "Please enter a valid full name (letters only, min 2 characters)."}), 400
    if not EMAIL_RE.match(email):
        return jsonify({"error": "Please enter a valid email address."}), 400
    if phone and not PHONE_RE.match(phone):
        return jsonify({"error": "Enter a valid 10-digit mobile number."}), 400
    if len(password) < 6:
        return jsonify({"error": "Password must be at least 6 characters long."}), 400

    existing = query_one("SELECT id FROM users WHERE email = %s", (email,))
    if existing:
        return jsonify({"error": "An account with this email already exists."}), 409

    pw_hash = bcrypt.generate_password_hash(password).decode("utf-8")
    user_id = execute(
        "INSERT INTO users (full_name, email, phone, password_hash) VALUES (%s, %s, %s, %s)",
        (full_name, email, phone, pw_hash),
    )

    session["user_id"] = user_id
    user = query_one(
        "SELECT id, full_name, email, phone, address, created_at FROM users WHERE id = %s",
        (user_id,),
    )
    return jsonify({"message": "Account created successfully!", "user": user}), 201


@app.post("/api/auth/login")
def api_login():
    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""
    remember = bool(data.get("remember"))

    if not EMAIL_RE.match(email) or not password:
        return jsonify({"error": "Please enter both a valid email and password."}), 400

    user_row = query_one(
        "SELECT id, full_name, email, phone, address, password_hash FROM users WHERE email = %s",
        (email,),
    )
    if not user_row or not bcrypt.check_password_hash(user_row["password_hash"], password):
        return jsonify({"error": "Invalid email or password."}), 401

    session.permanent = remember
    session["user_id"] = user_row["id"]
    user_row.pop("password_hash", None)
    return jsonify({"message": "Welcome back!", "user": user_row})


@app.post("/api/auth/logout")
def api_logout():
    session.clear()
    return jsonify({"message": "Logged out successfully."})


@app.get("/api/auth/me")
def api_me():
    return jsonify({"user": current_user()})


# ---------------------------------------------------------------------------
# Profile API
# ---------------------------------------------------------------------------

@app.get("/api/profile")
@login_required_api
def api_get_profile(user):
    orders = query_all(
        """
        SELECT id, order_code, customer_name, customer_phone, order_type, delivery_address,
               table_notes, payment_method, coupon_code, subtotal, discount_amount,
               delivery_fee, total_amount, status, created_at
        FROM orders
        WHERE user_id = %s
        ORDER BY created_at DESC
        """,
        (user["id"],),
    )

    if orders:
        order_ids = [o["id"] for o in orders]
        placeholders = ",".join(["%s"] * len(order_ids))
        items = query_all(
            f"SELECT order_id, item_id, item_name, unit_price, quantity, line_total FROM order_items WHERE order_id IN ({placeholders})",
            tuple(order_ids),
        )
        items_by_order: dict[int, list[dict]] = {}
        for item in items:
            items_by_order.setdefault(item["order_id"], []).append(item)
        for o in orders:
            o["items"] = items_by_order.get(o["id"], [])

    reservations = query_all(
        """
        SELECT id, booking_code, name, phone, res_date, res_time, guests, status, created_at
        FROM reservations
        WHERE user_id = %s
        ORDER BY res_date DESC, res_time DESC
        """,
        (user["id"],),
    )

    return jsonify({"user": user, "orders": orders, "reservations": reservations})


@app.put("/api/profile")
@login_required_api
def api_update_profile(user):
    data = request.get_json(silent=True) or {}
    full_name = (data.get("full_name") or user["full_name"]).strip()
    phone = re.sub(r"\D", "", (data.get("phone") if data.get("phone") is not None else user["phone"] or ""))
    address = (data.get("address") if data.get("address") is not None else user["address"] or "").strip()

    if not NAME_RE.match(full_name):
        return jsonify({"error": "Please enter a valid full name."}), 400
    if phone and not PHONE_RE.match(phone):
        return jsonify({"error": "Enter a valid 10-digit mobile number."}), 400

    execute(
        "UPDATE users SET full_name = %s, phone = %s, address = %s WHERE id = %s",
        (full_name, phone, address, user["id"]),
    )
    updated = query_one(
        "SELECT id, full_name, email, phone, address, created_at FROM users WHERE id = %s",
        (user["id"],),
    )
    return jsonify({"message": "Profile updated successfully.", "user": updated})


# ---------------------------------------------------------------------------
# Menu, Offers & Coupons API
# ---------------------------------------------------------------------------

@app.get("/api/menu")
def api_menu():
    category = (request.args.get("category") or "").strip()
    search = (request.args.get("q") or "").strip().lower()

    sql = "SELECT id, category AS cat, name, price, img, description AS `desc` FROM menu_items WHERE is_available = 1"
    params: list = []
    if category and category.lower() != "all":
        sql += " AND category = %s"
        params.append(category)
    if search:
        like = f"%{search}%"
        sql += " AND (LOWER(name) LIKE %s OR LOWER(description) LIKE %s OR LOWER(category) LIKE %s)"
        params.extend([like, like, like])
    sql += " ORDER BY id"

    items = query_all(sql, tuple(params))
    categories = [r["category"] for r in query_all("SELECT DISTINCT category FROM menu_items WHERE is_available = 1 ORDER BY category")]
    return jsonify({"items": items, "categories": ["All", *categories]})


@app.get("/api/offers")
def api_offers():
    daily = query_all(
        "SELECT id, day_label AS day, name, badge, description AS `desc`, price, old_price AS `old`, img FROM offers WHERE offer_type = 'daily' AND is_active = 1 ORDER BY id"
    )
    combo = query_all(
        "SELECT id, name, badge, description AS `desc`, price, old_price AS `old`, img FROM offers WHERE offer_type = 'combo' AND is_active = 1 ORDER BY id"
    )
    coupons = query_all(
        "SELECT code, discount_type, discount_value, max_discount, min_order, description FROM coupons WHERE is_active = 1"
    )
    return jsonify({"daily": daily, "combo": combo, "coupons": coupons})


@app.post("/api/coupons/validate")
def api_validate_coupon():
    data = request.get_json(silent=True) or {}
    code = data.get("code") or ""
    try:
        subtotal = float(data.get("subtotal") or 0)
    except (TypeError, ValueError):
        return jsonify({"valid": False, "discount": 0, "message": "Invalid subtotal."}), 400

    valid, discount, normalized, message = calculate_coupon_discount(code, subtotal)
    status = 200 if valid else 400
    return jsonify({
        "valid": valid,
        "code": normalized,
        "discount": discount,
        "message": message,
    }), status


# ---------------------------------------------------------------------------
# Orders API
# ---------------------------------------------------------------------------

@app.post("/api/orders")
def api_create_order():
    data = request.get_json(silent=True) or {}
    items_req = data.get("items") or []
    customer_name = (data.get("customer_name") or "").strip()
    customer_phone = re.sub(r"\D", "", (data.get("customer_phone") or ""))
    order_type = (data.get("order_type") or "Home Delivery").strip()
    delivery_address = (data.get("delivery_address") or "").strip()
    table_notes = (data.get("table_notes") or "").strip()
    payment_method = (data.get("payment_method") or "Cash").strip()
    coupon_code = (data.get("coupon_code") or "").strip().upper()

    if not items_req or not isinstance(items_req, list):
        return jsonify({"error": "Your cart is empty."}), 400
    if not NAME_RE.match(customer_name):
        return jsonify({"error": "Please enter your full name (letters only)."}), 400
    if not PHONE_RE.match(customer_phone):
        return jsonify({"error": "Enter a valid 10-digit mobile number."}), 400
    if order_type not in ALLOWED_ORDER_TYPES:
        return jsonify({"error": "Invalid order type selected."}), 400
    if order_type == "Home Delivery" and len(delivery_address) < 8:
        return jsonify({"error": "Please enter a complete delivery address."}), 400
    if payment_method not in ALLOWED_PAYMENT_METHODS:
        return jsonify({"error": "Invalid payment method selected."}), 400

    # Build authoritative price map from both menu_items and offers
    catalog_rows = query_all("SELECT id, name, price FROM menu_items WHERE is_available = 1")
    offer_rows = query_all("SELECT id, name, price FROM offers WHERE is_active = 1")
    catalog = {r["id"]: r for r in [*catalog_rows, *offer_rows]}

    verified_items = []
    subtotal = 0.0
    for entry in items_req:
        item_id = str(entry.get("id") or "").strip()
        try:
            qty = int(entry.get("quantity") or 0)
        except (TypeError, ValueError):
            qty = 0
        if item_id not in catalog or qty < 1 or qty > 50:
            return jsonify({"error": f"Invalid cart item or quantity for '{item_id}'."}), 400
        product = catalog[item_id]
        unit_price = float(product["price"])
        line_total = round(unit_price * qty, 2)
        subtotal += line_total
        verified_items.append({
            "item_id": item_id,
            "item_name": product["name"],
            "unit_price": unit_price,
            "quantity": qty,
            "line_total": line_total,
        })

    subtotal = round(subtotal, 2)
    discount_amount = 0.0
    applied_coupon = None
    if coupon_code:
        valid, disc, norm_code, msg = calculate_coupon_discount(coupon_code, subtotal)
        if not valid:
            return jsonify({"error": msg}), 400
        discount_amount = disc
        applied_coupon = norm_code

    delivery_fee = 40.0 if (order_type == "Home Delivery" and subtotal <= 500) else 0.0
    total_amount = round(max(0.0, subtotal - discount_amount) + delivery_fee, 2)

    order_code = f"TCH-{random.randint(10000, 99999)}"
    user_id = session.get("user_id")

    with db_cursor(dictionary=True, commit=True) as (_, cur):
        while True:
            cur.execute("SELECT id FROM orders WHERE order_code = %s", (order_code,))
            if not cur.fetchone():
                break
            order_code = f"TCH-{random.randint(10000, 99999)}"

        cur.execute(
            """
            INSERT INTO orders (
                order_code, user_id, customer_name, customer_phone, order_type,
                delivery_address, table_notes, payment_method, coupon_code,
                subtotal, discount_amount, delivery_fee, total_amount, status
            )
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, 'Confirmed')
            """,
            (
                order_code, user_id, customer_name, customer_phone, order_type,
                delivery_address, table_notes, payment_method, applied_coupon,
                subtotal, discount_amount, delivery_fee, total_amount,
            ),
        )
        order_id = cur.lastrowid

        cur.executemany(
            """
            INSERT INTO order_items (order_id, item_id, item_name, unit_price, quantity, line_total)
            VALUES (%s, %s, %s, %s, %s, %s)
            """,
            [
                (order_id, it["item_id"], it["item_name"], it["unit_price"], it["quantity"], it["line_total"])
                for it in verified_items
            ],
        )

    return jsonify({
        "message": "Order placed successfully!",
        "order": {
            "order_code": order_code,
            "customer_name": customer_name,
            "customer_phone": customer_phone,
            "order_type": order_type,
            "payment_method": payment_method,
            "coupon_code": applied_coupon,
            "subtotal": subtotal,
            "discount_amount": discount_amount,
            "delivery_fee": delivery_fee,
            "total_amount": total_amount,
            "status": "Confirmed",
            "items": verified_items,
        },
    }), 201


@app.get("/api/orders/<order_code>")
def api_get_order(order_code):
    order = query_one(
        """
        SELECT id, order_code, customer_name, customer_phone, order_type,
               delivery_address, table_notes, payment_method, coupon_code,
               subtotal, discount_amount, delivery_fee, total_amount, status, created_at
        FROM orders WHERE order_code = %s
        """,
        (order_code.strip().upper(),),
    )
    if not order:
        return jsonify({"error": "Order not found."}), 404
    order["items"] = query_all(
        "SELECT item_id, item_name, unit_price, quantity, line_total FROM order_items WHERE order_id = %s",
        (order["id"],),
    )
    return jsonify({"order": order})


# ---------------------------------------------------------------------------
# Table Reservations API
# ---------------------------------------------------------------------------

@app.post("/api/reservations")
def api_create_reservation():
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    phone = re.sub(r"\D", "", (data.get("phone") or ""))
    res_date_str = (data.get("date") or "").strip()
    res_time = (data.get("time") or "").strip()
    try:
        guests = int(data.get("guests") or 0)
    except (TypeError, ValueError):
        guests = 0

    if not NAME_RE.match(name):
        return jsonify({"error": "Please enter your full name (letters only)."}), 400
    if not PHONE_RE.match(phone):
        return jsonify({"error": "Enter a valid 10-digit mobile number."}), 400

    try:
        res_date_val = datetime.strptime(res_date_str, "%Y-%m-%d").date()
    except ValueError:
        return jsonify({"error": "Please choose a valid reservation date."}), 400

    today = date.today()
    if res_date_val < today:
        return jsonify({"error": "Reservation date cannot be in the past."}), 400

    if not re.match(r"^\d{2}:\d{2}$", res_time) or res_time < "08:00" or res_time > "22:30":
        return jsonify({"error": "We take bookings between 08:00 and 22:30."}), 400

    if res_date_val == today:
        now_time = datetime.now().strftime("%H:%M")
        if res_time <= now_time:
            return jsonify({"error": "That time slot has already passed today."}), 400

    if guests < 1 or guests > 12:
        return jsonify({"error": "Guests must be between 1 and 12."}), 400

    booking_code = generate_code("TCH")
    while query_one("SELECT id FROM reservations WHERE booking_code = %s", (booking_code,)):
        booking_code = generate_code("TCH")

    user_id = session.get("user_id")
    execute(
        """
        INSERT INTO reservations (booking_code, user_id, name, phone, res_date, res_time, guests, status)
        VALUES (%s, %s, %s, %s, %s, %s, %s, 'Confirmed')
        """,
        (booking_code, user_id, name, phone, res_date_str, res_time, guests),
    )

    return jsonify({
        "message": "Reservation confirmed!",
        "reservation": {
            "booking_code": booking_code,
            "name": name,
            "phone": phone,
            "date": res_date_str,
            "time": res_time,
            "guests": guests,
            "status": "Confirmed",
        },
    }), 201


@app.get("/api/reservations")
def api_get_reservations():
    booking_code = (request.args.get("booking_code") or "").strip().upper()
    if booking_code:
        row = query_one(
            "SELECT booking_code, name, phone, res_date, res_time, guests, status, created_at FROM reservations WHERE booking_code = %s",
            (booking_code,),
        )
        if not row:
            return jsonify({"error": "Booking not found."}), 404
        return jsonify({"reservation": row})

    user = current_user()
    if not user:
        return jsonify({"error": "Authentication or booking_code required."}), 401

    rows = query_all(
        "SELECT booking_code, name, phone, res_date, res_time, guests, status, created_at FROM reservations WHERE user_id = %s ORDER BY res_date DESC, res_time DESC",
        (user["id"],),
    )
    return jsonify({"reservations": rows})


# ---------------------------------------------------------------------------
# Customer Reviews API
# ---------------------------------------------------------------------------

def _review_payload():
    rows = query_all(
        "SELECT id, name, rating, comment AS text, display_date, created_at FROM reviews ORDER BY id DESC"
    )
    formatted = []
    for r in rows:
        date_label = r["display_date"]
        if not date_label and r["created_at"]:
            try:
                dt = datetime.fromisoformat(str(r["created_at"]))
                date_label = dt.strftime("%d %b %Y")
            except ValueError:
                date_label = "Recently"
        formatted.append({
            "id": r["id"],
            "name": r["name"],
            "rating": int(r["rating"]),
            "text": r["text"],
            "date": date_label or "Recently",
        })

    total = len(formatted)
    avg = round(sum(r["rating"] for r in formatted) / total, 1) if total else 0.0
    return {"reviews": formatted, "average_rating": avg, "total_reviews": total}


@app.get("/api/reviews")
def api_get_reviews():
    return jsonify(_review_payload())


@app.post("/api/reviews")
def api_create_review():
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    text = (data.get("text") or "").strip()
    try:
        rating = int(data.get("rating") or 0)
    except (TypeError, ValueError):
        rating = 0

    if len(name) < 2:
        return jsonify({"error": "Please enter your name."}), 400
    if rating < 1 or rating > 5:
        return jsonify({"error": "Please select a star rating (1–5)."}), 400
    if len(text) < 10:
        return jsonify({"error": "Please write at least 10 characters."}), 400

    user_id = session.get("user_id")
    execute(
        "INSERT INTO reviews (user_id, name, rating, comment, display_date) VALUES (%s, %s, %s, %s, %s)",
        (user_id, name, rating, text, "Just now"),
    )
    payload = _review_payload()
    payload["message"] = "Thank you for your review!"
    return jsonify(payload), 201


# ---------------------------------------------------------------------------
# Newsletter API
# ---------------------------------------------------------------------------

@app.post("/api/newsletter")
def api_newsletter():
    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip().lower()
    if not EMAIL_RE.match(email):
        return jsonify({"error": "Please enter a valid email address."}), 400

    existing = query_one("SELECT id FROM newsletter_subscribers WHERE email = %s", (email,))
    if existing:
        return jsonify({"message": "You are already subscribed to The Coffee House updates!"})

    execute("INSERT INTO newsletter_subscribers (email) VALUES (%s)", (email,))
    return jsonify({"message": "Subscribed! Welcome to the family ☕"}), 201


if __name__ == "__main__":
    app.run(debug=True)
