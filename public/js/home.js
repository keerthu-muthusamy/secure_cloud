// Already login pannirundha nera dashboard
fetch("/api/me").then(res => { if (res.ok) location.href = "dashboard.html"; });
