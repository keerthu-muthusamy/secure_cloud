document.getElementById("registerForm").addEventListener("submit", async e => {
    e.preventDefault();
    const $ = id => document.getElementById(id).value;
    const message = document.getElementById("registerMessage");
    if ($("password") !== $("confirmPassword")) {
        message.textContent = "Passwords do not match";
        return;
    }
    try {
        await api("/api/register", {
            method: "POST",
            body: { name: $("name"), email: $("email"), password: $("password") }
        });
        message.textContent = "Registered! Opening login...";
        setTimeout(() => location.href = "login.html", 1000);
    } catch (err) {
        message.textContent = err.message;
    }
});
