# gameapi
Game API

Node.js, Express, better-sqlite3 (for embedded RDBMS), and Lowdb or @seald-io/nedb (for embedded NoSQL), paired with jsonwebtoken and custom middleware for Role-Based Access Control (RBAC).
npm init -y
npm install express better-sqlite3 @seald-io/nedb jsonwebtoken bcryptjs dotenv

.env --- configuration
PORT=3000
ACCESS_TOKEN_SECRET=skyrivat_access_secret_change_me
REFRESH_TOKEN_SECRET=skyrivat_refresh_secret_change_me

Run :
node src\app.js
