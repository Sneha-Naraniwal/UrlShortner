const express = require("express");
const fs = require("fs");
const fsPromises = require("fs").promises;
const crypto = require("crypto");

const app = express();
app.use(express.json());

const DB_FILE = "./urls.jsonl"; 

let urlToCode = {};
let codeToUrl = {};

// 1. Load and surgically repair data line-by-line on boot
if (fs.existsSync(DB_FILE)) {
    const lines = fs.readFileSync(DB_FILE, "utf-8").split("\n");
    const validLines = [];
    let fileNeedsRepair = false;

    for (let line of lines) {
        if (!line.trim()) continue; // Skip empty rows
        
        try {
            const entry = JSON.parse(line);
            
            // Rebuild maps for healthy records
            codeToUrl[entry.code] = entry.url;
            urlToCode[entry.url] = entry.code;
            
            // Keep this line because it is valid JSON
            validLines.push(line);
        } catch (err) {
            // Intercepts the broken line and flags it for deletion
            console.warn(`SURGICAL REPAIR: Corrupt line removed: "${line}"`);
            fileNeedsRepair = true; 
        }
    }

    // Rewrite the file only if we actually filtered out corrupted lines
    if (fileNeedsRepair) {
        try {
            const cleanData = validLines.join("\n") + (validLines.length ? "\n" : "");
            fs.writeFileSync(DB_FILE, cleanData, "utf-8");
            console.log("SUCCESS: Database file cleaned and overwritten with valid data. ✨");
        } catch (repairErr) {
            console.error("FATAL: Failed to overwrite corrupted file:", repairErr);
        }
    }
}

// 2. Async Append Function (Transfers error handling responsibility upward)
async function appendToFileAsync(code, url) {
    const entryString = JSON.stringify({ code, url }) + "\n";
    await fsPromises.appendFile(DB_FILE, entryString, { flag: "a" });
}

function generateCode() {
    return crypto.randomBytes(4).toString("base64url"); 
}

// 3. Create short URL with Commit Confirmation Strategy
app.post("/shorten", async (req, res) => {
    try {
        const { url } = req.body;

        if (!url) {
            return res.status(400).json({ error: "URL is required" });
        }

        // Return same code if URL already exists
        if (urlToCode[url]) {
            return res.json({ shortCode: urlToCode[url] });
        }

        let code = generateCode();
        while (codeToUrl[code]) {
            code = generateCode();
        }

        // --- COMMIT ZONE ---
        // Step A: Attempt to write the bytes to disk. Execution pauses here.
        await appendToFileAsync(code, url);

        // Step B: COMMIT CONFIRMED! The disk write succeeded without crashing.
        // Now it is completely safe to update active memory maps.
        urlToCode[url] = code;
        codeToUrl[code] = url;

        // Step C: Respond with success to client
        res.json({ shortCode: code });

    } catch (diskError) {
        // Step D: Write failed. Memory maps stay clean, preventing phantom data.
        console.error("DURABILITY ERROR: Disk write failed before confirmation.", diskError);
        res.status(500).json({ 
            error: "Internal storage failure. Your transaction could not be securely saved." 
        });
    }
});

// 4. Redirect Route
app.get("/:code", (req, res) => {
    const url = codeToUrl[req.params.code];

    if (!url) {
        return res.status(404).send("Not found");
    }

    res.redirect(url);
});

// 5. Health Check
app.get("/", (req, res) => {
    res.send("URL Shortener running 🚀");
});

app.listen(3000, () => {
    console.log("Server running on http://localhost:3000");
});
