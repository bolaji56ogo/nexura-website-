exports.handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return {
      statusCode: 405,
      body: JSON.stringify({ error: "Method not allowed." })
    };
  }

  try {
    const { message } = JSON.parse(event.body || "{}");

    if (
      typeof message !== "string" ||
      !message.trim() ||
      message.length > 4000
    ) {
      return {
        statusCode: 400,
        body: JSON.stringify({ error: "Please enter a valid message." })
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
              content: "You are NEXURA AI, a helpful and intelligent assistant. Give clear, friendly and useful answers."
            },
            {
              role: "user",
              content: message.trim()
            }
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
      headers: {
        "Content-Type": "application/json"
      },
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
