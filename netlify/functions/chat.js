exports.handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return {
      statusCode: 405,
      body: JSON.stringify({ error: "Method not allowed." })
    };
  }

  try {
    const { messages, memory } = JSON.parse(event.body || "{}");

    if (!Array.isArray(messages) || messages.length === 0) {
      return {
        statusCode: 400,
        body: JSON.stringify({ error: "Please send a message." })
      };
    }

    const validMessages = messages
      .filter(item =>
        item &&
        ["user", "assistant"].includes(item.role) &&
        typeof item.content === "string" &&
        item.content.trim()
      )
      .slice(-20)
      .map(item => ({
        role: item.role,
        content: item.content.trim().slice(0, 4000)
      }));

    if (!validMessages.length ||
        validMessages[validMessages.length - 1].role !== "user") {
      return {
        statusCode: 400,
        body: JSON.stringify({ error: "Invalid conversation." })
      };
    }

    if (!process.env.GROQ_API_KEY) {
      return {
        statusCode: 500,
        body: JSON.stringify({ error: "AI connection is not configured." })
      };
    }

    const response = await fetch(
      "https://api.groq.com/openai/v1/chat/completions",
      {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${process.env.GROQ_API_KEY}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          model: "openai/gpt-oss-20b",
          messages: [
            {
              role: "system",
              content: `You are NEXURA AI, a helpful and intelligent assistant.

Give clear, friendly and useful answers.

Use the conversation history to understand context.

The user's saved personal memories are:
${typeof memory === "string" ? memory.slice(0, 3000) : "No saved memories yet."}

Use these memories only when relevant. Never invent personal facts. Respect requests to forget information.`
            },
            ...validMessages
          ],
          max_completion_tokens: 1000
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return {
        statusCode: 502,
        body: JSON.stringify({
          error: "The AI service is temporarily unavailable."
        })
      };
    }

    return {
      statusCode: 200,
      body: JSON.stringify({
        reply: data.choices?.[0]?.message?.content ||
          "I couldn't generate a response."
      })
    };

  } catch (error) {
    return {
      statusCode: 500,
      body: JSON.stringify({
        error: "Something went wrong. Please try again."
      })
    };
  }
};
