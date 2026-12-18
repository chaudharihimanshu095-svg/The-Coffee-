"use strict";

const money = (n) => "₹" + Number(n || 0).toLocaleString("en-IN");

function escapeHTML(str) {
    const div = document.createElement("div");
    div.textContent = String(str ?? "");
    return div.innerHTML;
}

const profName = document.getElementById("profName");
const profPhone = document.getElementById("profPhone");
const profAddress = document.getElementById("profAddress");
const profileMsg = document.getElementById("profileMsg");
const saveProfileBtn = document.getElementById("saveProfileBtn");

profPhone.addEventListener("input", () => {
    profPhone.value = profPhone.value.replace(/\D/g, "").slice(0, 10);
});

async function loadProfile() {
    try {
        const res = await fetch("/api/profile");
        if (res.status === 401) {
            window.location.href = "/login";
            return;
        }
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Could not load profile.");

        const user = data.user;
        document.getElementById("profileAvatar").textContent = (user.full_name || "U").charAt(0).toUpperCase();
        document.getElementById("profileHeading").textContent = user.full_name || "My Profile";
        document.getElementById("profileEmail").textContent = user.email || "";

        profName.value = user.full_name || "";
        profPhone.value = user.phone || "";
        profAddress.value = user.address || "";

        renderOrders(data.orders || []);
        renderReservations(data.reservations || []);
    } catch (err) {
        document.getElementById("ordersList").innerHTML = `<p class="muted">${escapeHTML(err.message)}</p>`;
        document.getElementById("reservationsList").innerHTML = `<p class="muted">${escapeHTML(err.message)}</p>`;
    }
}

function renderOrders(orders) {
    const el = document.getElementById("ordersList");
    if (!orders.length) {
        el.innerHTML = `<p class="muted">You haven't placed any orders yet.</p>`;
        return;
    }
    el.innerHTML = orders
        .map((o) => {
            const itemsText = (o.items || [])
                .map((it) => `${escapeHTML(it.item_name)} &times; ${it.quantity} (${money(it.line_total)})`)
                .join(" &bull; ");
            const dateStr = o.created_at ? new Date(o.created_at).toLocaleString("en-IN") : "";
            return `
            <div class="record">
                <div class="record-top">
                    <span class="code-badge">${escapeHTML(o.order_code)}</span>
                    <span class="status-pill">${escapeHTML(o.status)}</span>
                </div>
                <div class="record-meta">
                    ${escapeHTML(o.order_type)} &bull; ${escapeHTML(o.payment_method)} &bull; <strong>${money(o.total_amount)}</strong>
                    ${o.coupon_code ? ` &bull; Coupon: <b>${escapeHTML(o.coupon_code)}</b>` : ""}
                    <br /><small>${escapeHTML(dateStr)}</small>
                </div>
                <div class="record-items">${itemsText}</div>
            </div>`;
        })
        .join("");
}

function renderReservations(reservations) {
    const el = document.getElementById("reservationsList");
    if (!reservations.length) {
        el.innerHTML = `<p class="muted">No table reservations yet.</p>`;
        return;
    }
    el.innerHTML = reservations
        .map(
            (r) => `
            <div class="record">
                <div class="record-top">
                    <span class="code-badge">${escapeHTML(r.booking_code)}</span>
                    <span class="status-pill">${escapeHTML(r.status)}</span>
                </div>
                <div class="record-meta">
                    Date: <strong>${escapeHTML(r.res_date)}</strong> at <strong>${escapeHTML(r.res_time)}</strong> &bull; ${r.guests} ${r.guests === 1 ? "Guest" : "Guests"}
                </div>
            </div>`
        )
        .join("");
}

document.getElementById("profileForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    saveProfileBtn.disabled = true;
    saveProfileBtn.textContent = "Saving...";
    profileMsg.textContent = "";

    try {
        const res = await fetch("/api/profile", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                full_name: profName.value.trim(),
                phone: profPhone.value.trim(),
                address: profAddress.value.trim(),
            }),
        });
        const data = await res.json();
        if (!res.ok) {
            profileMsg.textContent = data.error || "Update failed.";
            profileMsg.style.color = "#c0392b";
            return;
        }
        document.getElementById("profileHeading").textContent = data.user.full_name;
        document.getElementById("profileAvatar").textContent = data.user.full_name.charAt(0).toUpperCase();
        profileMsg.textContent = data.message || "Profile updated!";
        profileMsg.style.color = "#1e7a3a";
    } catch {
        profileMsg.textContent = "Unable to connect to server.";
        profileMsg.style.color = "#c0392b";
    } finally {
        saveProfileBtn.disabled = false;
        saveProfileBtn.textContent = "Save Changes";
    }
});

loadProfile();
