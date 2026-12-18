"use strict";

const fullName = document.getElementById("fullName");
const email = document.getElementById("email");
const phone = document.getElementById("phone");
const password = document.getElementById("password");
const confirmPassword = document.getElementById("confirmPassword");
const togglePassword = document.getElementById("togglePassword");
const signupForm = document.getElementById("signupForm");
const signupBtn = document.getElementById("signupBtn");
const message = document.getElementById("message");

phone.addEventListener("input", function () {
    phone.value = phone.value.replace(/\D/g, "").slice(0, 10);
});

togglePassword.addEventListener("click", function () {
    if (password.type === "password") {
        password.type = "text";
        togglePassword.textContent = "Hide";
    } else {
        password.type = "password";
        togglePassword.textContent = "Show";
    }
});

signupForm.addEventListener("submit", async function (e) {
    e.preventDefault();

    const nameVal = fullName.value.trim();
    const emailVal = email.value.trim();
    const phoneVal = phone.value.trim();
    const passVal = password.value;
    const confirmVal = confirmPassword.value;

    if (!nameVal || !emailVal || !phoneVal || !passVal) {
        message.textContent = "Please fill in all fields.";
        message.style.color = "#c0392b";
        return;
    }

    if (passVal.length < 6) {
        message.textContent = "Password must be at least 6 characters.";
        message.style.color = "#c0392b";
        return;
    }

    if (passVal !== confirmVal) {
        message.textContent = "Passwords do not match.";
        message.style.color = "#c0392b";
        return;
    }

    signupBtn.disabled = true;
    signupBtn.textContent = "Creating account...";
    message.textContent = "";

    try {
        const res = await fetch("/api/auth/signup", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                full_name: nameVal,
                email: emailVal,
                phone: phoneVal,
                password: passVal,
            }),
        });
        const data = await res.json();

        if (!res.ok) {
            message.textContent = data.error || "Sign up failed.";
            message.style.color = "#c0392b";
            return;
        }

        message.textContent = data.message || "Account created!";
        message.style.color = "#1e7a3a";
        setTimeout(() => {
            window.location.href = "/profile";
        }, 600);
    } catch {
        message.textContent = "Unable to connect to server.";
        message.style.color = "#c0392b";
    } finally {
        signupBtn.disabled = false;
        signupBtn.textContent = "Create Account";
    }
});
