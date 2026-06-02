const express = require("express");
const fs = require("fs");
const crypto = require("crypto");

const app = express();
app.use(express.json());

// 1. Change file extension to .jsonl (JSON Lines)
const DB_FILE = "./urls.jsonl"; 

let urlToCode = {};
let codeToUrl = {};

// 2. Load existing data line-by-line on startup
if (fs.existsSync(DB_FILE)) {
    const lines = fs.readFileSync(DB_FILE, "utf-8").split("\n");
    
    for (let line of lines) {
        if (!line.trim()) continue; // Skip empty lines
        
        try {
            const entry = JSON.parse(line);
            // Rebuild both in-memory maps
            codeToUrl[entry.code] = entry.url;
            urlToCode[entry.url] = entry.code;
        } catch (err) {
            console.error("Error parsing line:", err);
        }
    }
}

// 3. New append function (Never rewrites old data)
function appendToFile(code, url) {
    const entryString = JSON.stringify({ code, url }) + "\n";
    fs.appendFileSync(DB_FILE, entryString); 
}

function generateCode() {
    return crypto.randomBytes(4).toString("base64url"); 
}

app.post("/shorten", (req, res) => {
    const { url } = req.body;

    if (!url) {
        return res.status(400).json({ error: "URL is required" });
    }

    if (urlToCode[url]) {
        return res.json({ shortCode: urlToCode[url] });
    }

    let code = generateCode();
    while (codeToUrl[code]) {
        code = generateCode();
    }

    urlToCode[url] = code;
    codeToUrl[code] = url;

    // 4. Only save the single new item to the disk
    appendToFile(code, url);

    res.json({ shortCode: code });
});

app.get("/:code", (req, res) => {
    const url = codeToUrl[req.params.code];
    if (!url) return res.status(404).send("Not found");
    res.redirect(url);
});

app.get("/", (req, res) => {
    res.send("URL Shortener running 🚀");
});

app.listen(3000, () => {
    console.log("Server running on http://localhost:3000");
});
