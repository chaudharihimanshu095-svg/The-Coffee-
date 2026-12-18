from contextlib import contextmanager
from decimal import Decimal
from pathlib import Path
import mysql.connector
from mysql.connector import Error as MySQLError

from config import Config

SCHEMA_PATH = Path(__file__).resolve().parent / "schema.sql"

SEED_MENU = [
    ("c1", "Coffee", "Classic Espresso", 149, "1510707577719-ae7c14805e3a", "A bold double shot with rich crema and a caramel finish."),
    ("c2", "Coffee", "Velvet Cappuccino", 199, "1572442388796-11668a67e53d", "Equal parts espresso, steamed milk and silky microfoam."),
    ("c3", "Coffee", "Signature Latte", 219, "1495474472287-4d71bcdd2085", "Smooth espresso with creamy milk and house vanilla."),
    ("c4", "Coffee", "Dark Chocolate Mocha", 239, "1578314675249-a6910f80cc4e", "Espresso, Belgian dark chocolate and whipped cream."),
    ("t1", "Tea", "Masala Chai", 129, "1564890369478-c89ca6d9cde9", "Slow-simmered Assam tea with ginger, cardamom and spice."),
    ("t2", "Tea", "Ceremonial Matcha", 249, "1515823064-d6e0c04616a7", "Stone-ground Japanese matcha whisked with oat milk."),
    ("t3", "Tea", "Honey Lemon Green Tea", 159, "1544787219-7f47ccb76574", "Light, refreshing green tea with wild honey and lemon."),
    ("cc1", "Cold Coffee", "Iced Caramel Macchiato", 249, "1461023058943-07fcbe16d735", "Chilled espresso over milk with buttery caramel drizzle."),
    ("cc2", "Cold Coffee", "Classic Cold Brew", 219, "1517701604599-bb29b565090c", "Steeped 18 hours for an ultra-smooth, low-acid finish."),
    ("cc3", "Cold Coffee", "Frappé Supreme", 269, "1592663527359-cf6642f54cff", "Blended coffee, ice cream and chocolate shavings."),
    ("p1", "Pizza", "Margherita Classica", 349, "1574071318508-1cdbab80d002", "San Marzano tomato, fresh mozzarella and basil on thin crust."),
    ("p2", "Pizza", "Pepperoni Fire", 429, "1513104890138-7c749659a591", "Crispy pepperoni, mozzarella and a drizzle of hot honey."),
    ("p3", "Pizza", "Garden Veggie Delight", 389, "1565299624946-b28f40a0ae38", "Bell peppers, olives, mushrooms, corn and sweet onions."),
    ("b1", "Burgers", "House Classic Burger", 319, "1568901346375-23c9450c58cd", "Juicy patty, cheddar, lettuce, tomato and secret sauce in a brioche bun."),
    ("b2", "Burgers", "Crispy Chicken Burger", 299, "1550547660-d9450f859349", "Buttermilk-fried chicken, slaw and chipotle mayo."),
    ("b3", "Burgers", "Smoky Veggie Burger", 279, "1571091718767-18b5b1457add", "Black bean & beetroot patty with smoked paprika aioli."),
    ("s1", "Sandwiches", "Grilled Club Sandwich", 249, "1528735602780-2552fd46c7af", "Triple-decker with chicken, egg, lettuce and tomato."),
    ("s2", "Sandwiches", "Paneer Tikka Panini", 229, "1509722747041-616f39b57569", "Spiced paneer, peppers and mint chutney, pressed golden."),
    ("s3", "Sandwiches", "Avocado Toast", 259, "1565299507177-b0ac66763828", "Sourdough, smashed avocado, cherry tomato and chilli flakes."),
    ("d1", "Desserts", "Chocolate Lava Cake", 219, "1578985545062-69928b1d9587", "Warm molten centre served with vanilla bean ice cream."),
    ("d2", "Desserts", "Glazed Donuts (2 pcs)", 159, "1551024601-bec78aea704b", "Fluffy, hand-glazed donuts, baked fresh every morning."),
    ("d3", "Desserts", "Blueberry Cheesecake", 249, "1488477181946-6428a0291777", "Creamy New York-style cheesecake with blueberry compote."),
    ("d4", "Desserts", "Fudgy Brownie Sundae", 229, "1563729784474-d77dbb933a9e", "Walnut brownie, ice cream, hot fudge and a cherry on top."),
]

SEED_OFFERS = [
    ("o1", "daily", "Monday", "Morning Brew Special", "30% OFF", "Any hot coffee + a butter croissant before 11 AM.", 229, 329, "1509042239860-f550ce710b93"),
    ("o2", "daily", "Wednesday", "Pizza Night", "BUY 1 GET 1", "Buy any medium pizza and get a second one free after 6 PM.", 389, 778, "1513104890138-7c749659a591"),
    ("o3", "daily", "Weekend", "Sweet Sunday", "25% OFF", "All desserts at a special price every Saturday & Sunday.", 179, 239, "1551024601-bec78aea704b"),
    ("k1", "combo", None, "Coffee + Sandwich Combo", "SAVE ₹90", "Any latte or cappuccino with a Grilled Club Sandwich.", 379, 469, "1528735602780-2552fd46c7af"),
    ("k2", "combo", None, "Burger + Cold Coffee Combo", "SAVE ₹110", "House Classic Burger with a Classic Cold Brew.", 429, 539, "1568901346375-23c9450c58cd"),
    ("k3", "combo", None, "Date Night for Two", "SAVE ₹200", "Margherita pizza, 2 lattes and a Chocolate Lava Cake.", 799, 999, "1559925393-8be0ec4767c8"),
]

SEED_COUPONS = [
    ("WELCOME20", "percent", 20, 150, 0, "20% off (max ₹150)"),
    ("COFFEE10", "percent", 10, None, 0, "10% off any order"),
    ("FLAT50", "flat", 50, None, 400, "₹50 off above ₹400"),
]

SEED_REVIEWS = [
    ("Ananya Sharma", 5, "The best cappuccino I've had in the city. The ambience is so calm and beautiful — my favourite spot for weekend catch-ups.", "2 weeks ago"),
    ("Rohan Mehta", 5, "Ordered the Date Night combo and it was fantastic. The pizza crust was perfect and the lava cake is dangerously good.", "1 month ago"),
    ("Priya Nair", 4, "Lovely staff and super-fast service. The cold brew is smooth and strong. Would love a few more vegan options!", "1 month ago"),
    ("Karan Verma", 5, "Great place to work for a few hours. Fast Wi-Fi, amazing chai and the paneer panini is a must-try.", "2 months ago"),
]


def serialize_row(row: dict) -> dict:
    """Convert Decimal and date/time objects in a MySQL dict row to JSON-friendly types."""
    if not row:
        return row
    cleaned = {}
    for k, v in row.items():
        if isinstance(v, Decimal):
            cleaned[k] = float(v) if v % 1 else int(v)
        elif hasattr(v, "isoformat"):
            cleaned[k] = v.isoformat()
        else:
            cleaned[k] = v
    return cleaned


def get_connection(use_db: bool = True):
    """Create a MySQL connection using configured credentials."""
    kwargs = {
        "host": Config.MYSQL_HOST,
        "port": Config.MYSQL_PORT,
        "user": Config.MYSQL_USER,
        "password": Config.MYSQL_PASSWORD,
        "charset": "utf8mb4",
        "use_unicode": True,
    }
    if use_db:
        kwargs["database"] = Config.MYSQL_DB
    return mysql.connector.connect(**kwargs)


@contextmanager
def db_cursor(dictionary: bool = True, commit: bool = False):
    """Yield a MySQL cursor and close connection cleanly."""
    conn = get_connection(use_db=True)
    cursor = conn.cursor(dictionary=dictionary)
    try:
        yield conn, cursor
        if commit:
            conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        cursor.close()
        conn.close()


def query_all(sql: str, params: tuple = ()) -> list[dict]:
    with db_cursor(dictionary=True) as (_, cursor):
        cursor.execute(sql, params)
        return [serialize_row(r) for r in cursor.fetchall()]


def query_one(sql: str, params: tuple = ()) -> dict | None:
    with db_cursor(dictionary=True) as (_, cursor):
        cursor.execute(sql, params)
        row = cursor.fetchone()
        return serialize_row(row) if row else None


def execute(sql: str, params: tuple = ()) -> int:
    with db_cursor(dictionary=True, commit=True) as (_, cursor):
        cursor.execute(sql, params)
        return cursor.lastrowid


def init_db() -> tuple[bool, str]:
    """Create database, tables, and initial seed rows if empty."""
    try:
        conn = get_connection(use_db=False)
        cursor = conn.cursor()
        schema_sql = SCHEMA_PATH.read_text(encoding="utf-8")
        for stmt in schema_sql.split(";"):
            stmt = stmt.strip()
            if stmt:
                cursor.execute(stmt)
        conn.commit()
        cursor.close()
        conn.close()

        # Upgrade databases created by older versions of the application.
        with db_cursor(dictionary=False, commit=True) as (_, cur):
            cur.execute("SHOW COLUMNS FROM users")
            user_columns = {row[0] for row in cur.fetchall()}
            if "phone" not in user_columns and "mobile" in user_columns:
                cur.execute("ALTER TABLE users CHANGE mobile phone VARCHAR(20) DEFAULT ''")
                user_columns.remove("mobile")
                user_columns.add("phone")
            elif "phone" not in user_columns:
                cur.execute("ALTER TABLE users ADD COLUMN phone VARCHAR(20) DEFAULT ''")
                user_columns.add("phone")
            if "address" not in user_columns:
                cur.execute("ALTER TABLE users ADD COLUMN address TEXT")

        with db_cursor(dictionary=False, commit=True) as (_, cur):
            cur.execute("SELECT COUNT(*) FROM menu_items")
            if cur.fetchone()[0] == 0:
                cur.executemany(
                    "INSERT INTO menu_items (id, category, name, price, img, description) VALUES (%s, %s, %s, %s, %s, %s)",
                    SEED_MENU,
                )

            cur.execute("SELECT COUNT(*) FROM offers")
            if cur.fetchone()[0] == 0:
                cur.executemany(
                    "INSERT INTO offers (id, offer_type, day_label, name, badge, description, price, old_price, img) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)",
                    SEED_OFFERS,
                )

            cur.execute("SELECT COUNT(*) FROM coupons")
            if cur.fetchone()[0] == 0:
                cur.executemany(
                    "INSERT INTO coupons (code, discount_type, discount_value, max_discount, min_order, description) VALUES (%s, %s, %s, %s, %s, %s)",
                    SEED_COUPONS,
                )

            cur.execute("SELECT COUNT(*) FROM reviews")
            if cur.fetchone()[0] == 0:
                cur.executemany(
                    "INSERT INTO reviews (name, rating, comment, display_date) VALUES (%s, %s, %s, %s)",
                    SEED_REVIEWS,
                )

        return True, "Database initialized successfully."
    except MySQLError as exc:
        return False, f"MySQL error: {exc}"
