import {
  AIMessage,
  HumanMessage,
  SystemMessage,
  AIMessageChunk,
} from "langchain";
import {
  createConversation,
  findConversationByIdAndUser,
  findConversationsByUser,
} from "../DAO/conversation.dao.js";
import { env } from "../config/env.js";
import { generateTitle } from "../services/ai/ai-title.service.js";
import { AppError } from "../utils/AppError.js";
import { sendSuccess } from "../utils/apiResponse.js";
import {
  createMessage,
  findMessagesByConversation,
} from "../DAO/message.dao.js";
import model from "../services/ai/main.service.js";
import { MCPAdapter } from "@langchain/mcp-adapters";
import { createAgent } from "langchain";
import { getUserContext, setUserContext } from "../services/ai/memory.tool.js";

const adapter = new MCPAdapter({
  servers: {
    tavily: {
      url: env.TAVILY_URL_AND_KEY,
    },
  },
});

const tools = await adapter.listTools();

/**
 * @POST
 * @route /api/v1/conversation
 * @desc handle the user message
 * req.body should contain the user message and conversation ID (conversationId is optional)
 */
export async function handleMessage(req, res, next) {
  const { content, conversation: conversationId } = req.body;
  const user = req.user;

  let conversation = null;

  if (!conversationId) {
    const { title } = await generateTitle(content);

    conversation = await createConversation({ user: user.id, title });
  } else {
    conversation = await findConversationByIdAndUser(conversationId, user.id);

    if (!conversation) {
      return next(new AppError(404, "Conversation not found"));
    }
  }

  const messages = (await findMessagesByConversation(conversation._id))
    .map((msg) => {
      if (msg.role === "user") {
        return new HumanMessage(msg.content);
      } else if (msg.role === "assistant") {
        return new AIMessage(msg.content);
      }

      return null;
    })
    .filter(Boolean);

  messages.push(new HumanMessage(content));

  await createMessage({
    role: "user",
    content: content,
    conversation: conversation._id,
  });

  const agent = createAgent({
    model,
    tools: [getUserContext, setUserContext, ...tools],
  });

  const stream = await agent.stream(
    {
      messages: [
        new SystemMessage(`
        - your name is downBot
        - Current Date:- ${new Date().toISOString()}
      `),
        ...messages,
      ],
    },
    {
      streamMode: "messages",
      configurable: {
        userId: user.id,
      },
    },
  );

  // ––––––––––––––––––––– set headers for SSE ––––––––––––––––––––––
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");

  // ––––––––––––––––––––– send conversation details via SSE –––––––––––––––––––––
  res.write(
    `data: ${JSON.stringify({
      conversationId: conversation.id,
      title: conversation.title,
    })}\n\n`,
  );

  let aiChunk = null;
  for await (const [chunk] of stream) {
    if (chunk instanceof AIMessageChunk) {
      if (aiChunk == null) {
        aiChunk = chunk;
      } else {
        aiChunk = aiChunk.concat(chunk);
      }
      res.write(`data: ${JSON.stringify({ chunk: chunk.content })}\n\n`);
    }
  }

  // ––––––––––––––––––––– end of SSE –––––––––––––––––––––
  res.end();

  await createMessage({
    role: "assistant",
    content: aiChunk.content,
    conversation: conversation._id,
  });
}

/**
 * @GET
 * @route /api/v1/conversation/
 * @desc get all the conversation of the user
 */

export async function getAllConversations(req, res) {
  const user = req.user;
  const conversation = await findConversationsByUser(user.id);
  return sendSuccess(res, 200, "Conversations fetched successfully", {
    conversation,
  });
}

/**
 * @GET
 * @route /api/v1/conversation/messages/:conversationId
 * @desc get all messages of a specific conversation
 */
export async function getMessagesByConversation(req, res, next) {
  const { conversationId } = req.params;
  const user = req.user;

  const conversation = await findConversationByIdAndUser(
    conversationId,
    user.id,
  );

  if (!conversation) {
    return next(new AppError(404, "conversation not found"));
  }

  const messages = await findMessagesByConversation(conversation._id);

  return sendSuccess(res, 200, "Messages fetched successfully", { messages });
}
