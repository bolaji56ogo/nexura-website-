export default async function handler(req, res) {
    if (req.method !== "POST") {
        return res.status(405).json({
            error: "Method not allowed"
        });
    }

    try {
        const apiKey = process.env.GROQ_API_KEY;

        if (!apiKey) {
            return res.status(500).json({
                error: "AI service is not configured yet."
            });
        }

        const { messages, memory, image } = req.body || {};

        if (!Array.isArray(messages) || messages.length === 0) {
            return res.status(400).json({
                error: "Please send a message."
            });
        }

        const conversation = messages
            .filter(m =>
                m &&
                ["user", "assistant"].includes(m.role) &&
                typeof m.content === "string"
            )
            .slice(-20)
            .map(m => ({
                role: m.role,
                content: m.content.slice(0, 4000)
            }));

        if (!conversation.length) {
            return res.status(400).json({
                error: "No valid messages found."
            });
        }

        let memoryText = "";

        if (typeof memory === "string") {
            memoryText = memory.slice(0, 3000);
        } else if (Array.isArray(memory)) {
            memoryText = memory
                .slice(0, 20)
                .join("\n")
                .slice(0, 3000);
        }

        const systemMessage = {
            role: "system",
            content:
                "You are NEXURA, a helpful AI assistant. " +
                "Be friendly, clear, accurate and useful. " +
                "Help with learning, writing, coding and research. " +
                (memoryText
                    ? "Relevant saved user memory: " + memoryText
                    : "")
        };

        if (image) {
            if (
                typeof image !== "string" ||
                !/^data:image\/(jpeg|png|webp);base64,/.test(image) ||
                image.length > 4200000
            ) {
                return res.status(400).json({
                    error: "Invalid image or image too large."
                });
            }

            const lastMessage = conversation[conversation.length - 1];

            if (lastMessage.role !== "user") {
                return res.status(400).json({
                    error: "An image must accompany a user message."
                });
            }

            lastMessage.content = [
                {
                    type: "text",
                    text: lastMessage.content
                },
                {
                    type: "image_url",
                    image_url: {
                        url: image
                    }
                }
            ];
        }

        const response = await fetch(
            "https://api.groq.com/openai/v1/chat/completions",
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${apiKey}`
                },
                body: JSON.stringify({
                    model: image
                        ? "qwen/qwen3.8-27b"
                        : "openai/gpt-oss-20b",
                    messages: [
                        systemMessage,
                        ...conversation
                    ],
                    max_completion_tokens: 1024
                })
            }
        );

        if (!response.ok) {
            return res.status(502).json({
                error: "NEXURA AI could not respond. Please try again."
            });
        }

        const data = await response.json();

        const reply =
            data.choices?.[0]?.message?.content;

        if (!reply) {
            return res.status(502).json({
                error: "NEXURA received an empty response."
            });
        }

        return res.status(200).json({ reply });

    } catch (error) {
        return res.status(500).json({
            error: "Something went wrong. Please try again."
        });
    }
            }
