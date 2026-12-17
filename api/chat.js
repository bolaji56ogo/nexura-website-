export default async function handler(req, res) {
    if (req.method !== "POST") {
        return res.status(405).json({
            error: "Method not allowed"
        });
    }

    const { message } = req.body || {};

    if (!message || typeof message !== "string") {
        return res.status(400).json({
            error: "Please provide a message."
        });
    }

    return res.status(503).json({
        reply: "NEXURA AI's intelligence engine is not connected yet."
    });
}
