document.getElementById("loginForm").addEventListener("submit", async e => {
    e.preventDefault();
    try {
        await api("/api/login", {
            method: "POST",
            body: {
                email: document.getElementById("email").value,
                password: document.getElementById("password").value
            }
        });
        location.href = "dashboard.html";
    } catch (err) {
        document.getElementById("loginMessage").textContent = err.message;
    }
});
