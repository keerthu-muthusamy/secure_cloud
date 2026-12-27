// Unga MySQL Workbench password-a inga podunga
module.exports = {
    db: {
        host: process.env.DB_HOST || "localhost",
        port: Number(process.env.DB_PORT || 3306),
        user: process.env.DB_USER || "root",
        password: process.env.DB_PASSWORD || "Keerthana@2006",
        database: "secure_cloud_db"
    },
    port: Number(process.env.PORT || 3000),
    maxFileMB: 10
};
