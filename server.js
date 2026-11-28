
const express = require("express");
const app = express();
const PORT = 3000;

app.use(express.static(__dirname));

async function getUserId(username) {
    if (/^\d+$/.test(username)) return username;

    const response = await fetch(
        "https://users.roblox.com/v1/usernames/users",
        {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                usernames: [username],
                excludeBannedUsers: false
            })
        }
    );

    if (!response.ok) {
        throw new Error(`Roblox username API error: ${response.status}`);
    }

    const data = await response.json();

    if (!data.data?.length) {
        throw new Error("Roblox username not found");
    }

    return String(data.data[0].id);
}

async function getThumbnail(userId) {
    const url =
        `https://thumbnails.roblox.com/v1/users/avatar-headshot` +
        `?userIds=${userId}&size=420x420&format=Png&isCircular=false`;

    for (let i = 0; i < 10; i++) {
        const response = await fetch(url);

        if (!response.ok) {
            throw new Error(`Thumbnail API error: ${response.status}`);
        }

        const data = await response.json();
        const item = data.data?.[0];

        if (!item) throw new Error("Thumbnail unavailable");

        if (item.state === "Completed" && item.imageUrl) {
            return item.imageUrl;
        }

        if (item.state === "Blocked") {
            throw new Error("Avatar is blocked");
        }

        await new Promise(resolve => setTimeout(resolve, 1000));
    }

    throw new Error("Avatar thumbnail timed out");
}

app.get("/api/avatar/:username", async (req, res) => {
    try {
        const username = req.params.username.trim();

        if (!username) {
            return res.status(400).json({
                error: "Username required"
            });
        }

        const userId = await getUserId(username);

        res.json({
            username,
            userId,
            imageUrl: `/api/avatar-image/${userId}`
        });

    } catch (error) {
        console.error(error);
        res.status(500).json({ error: error.message });
    }
});

app.get("/api/avatar-image/:userId", async (req, res) => {
    try {
        const userId = req.params.userId;

        if (!/^\d+$/.test(userId)) {
            return res.status(400).send("Invalid user ID");
        }

        const imageUrl = await getThumbnail(userId);
        const response = await fetch(imageUrl);

        if (!response.ok) {
            throw new Error("Could not download avatar");
        }

        const contentType = response.headers.get("content-type") || "";

        if (!contentType.startsWith("image/")) {
            throw new Error("Invalid image response");
        }

        const buffer = Buffer.from(await response.arrayBuffer());

        res.set({
            "Content-Type": contentType,
            "Cache-Control": "public, max-age=3600",
            "X-Content-Type-Options": "nosniff"
        });

        res.send(buffer);

    } catch (error) {
        console.error(error);
        res.status(502).send(error.message);
    }
});

app.listen(PORT, () => {
    console.log(`Team of the Week running at http://localhost:${PORT}`);
});
