"use strict";

const password = document.getElementById("password");
const togglePassword = document.getElementById("togglePassword");
const loginForm = document.getElementById("loginForm");
const loginBtn = document.getElementById("loginBtn");
const message = document.getElementById("message");

togglePassword.addEventListener("click", function () {
    if (password.type === "password") {
        password.type = "text";
        togglePassword.textContent = "Hide";
    } else {
        password.type = "password";
        togglePassword.textContent = "Show";
    }
});

loginForm.addEventListener("submit", async function (e) {
    e.preventDefault();

    const email = document.getElementById("email").value.trim();
    const pass = password.value;
    const remember = document.getElementById("remember").checked;

    if (!email || !pass) {
        message.textContent = "Please fill all fields.";
        message.style.color = "#c0392b";
        return;
    }

    loginBtn.disabled = true;
    loginBtn.textContent = "Signing in...";
    message.textContent = "";

    try {
        const res = await fetch("/api/auth/login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email, password: pass, remember }),
        });
        const data = await res.json();

        if (!res.ok) {
            message.textContent = data.error || "Login failed.";
            message.style.color = "#c0392b";
            return;
        }

        message.textContent = data.message || "Welcome back!";
        message.style.color = "#1e7a3a";
        setTimeout(() => {
            window.location.href = "/profile";
        }, 500);
    } catch (err) {
        message.textContent = "Unable to connect to server.";
        message.style.color = "#c0392b";
    } finally {
        loginBtn.disabled = false;
        loginBtn.textContent = "Login Now";
    }
});
