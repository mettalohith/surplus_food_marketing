import Conversation from '../models/Conversation.js';
import ChatMessage from '../models/ChatMessage.js';
import { AppError } from '../utils/apiResponse.js';
import { answerWithRAG } from './ragService.js';

export const handleUserChat = async ({
  user,
  conversationId,
  message,
  mode = 'assistant',
  language = 'en',
}) => {
  if (!message || !String(message).trim()) {
    throw new AppError('Chat message cannot be empty.', 400);
  }

  let conversation = null;
  if (conversationId) {
    conversation = await Conversation.findById(conversationId);
    if (!conversation) {
      throw new AppError('Conversation not found.', 404);
    }
    if (!conversation.userId.equals(user._id)) {
      throw new AppError('You are not authorized to access this conversation.', 403);
    }
  } else {
    conversation = await Conversation.create({
      userId: user._id,
      roleContext: user.role,
      mode,
      title: String(message).trim().slice(0, 60),
      language,
    });
  }

  const history = await ChatMessage.find({ conversationId: conversation._id })
    .sort({ createdAt: 1 })
    .limit(12)
    .lean();

  const userMsg = await ChatMessage.create({
    conversationId: conversation._id,
    userId: user._id,
    sender: 'user',
    content: String(message).trim(),
    language,
  });

  const ragResult = await answerWithRAG({
    question: String(message).trim(),
    role: user.role,
    mode: conversation.mode,
    history,
    language,
  });

  const assistantMsg = await ChatMessage.create({
    conversationId: conversation._id,
    userId: user._id,
    sender: 'assistant',
    content: ragResult.answer,
    language,
    citations: ragResult.citations,
    groundedInKnowledgeBase: ragResult.groundedInKnowledgeBase,
  });

  conversation.lastMessageAt = new Date();
  conversation.language = language;
  await conversation.save();

  return {
    conversation,
    userMessage: userMsg,
    assistantMessage: assistantMsg,
  };
};

export const getUserConversations = async (userId) => {
  return Conversation.find({ userId }).sort({ lastMessageAt: -1 }).limit(20);
};

export const getConversationMessages = async (conversationId, userId) => {
  const conversation = await Conversation.findById(conversationId);
  if (!conversation) {
    throw new AppError('Conversation not found.', 404);
  }
  if (!conversation.userId.equals(userId)) {
    throw new AppError('You are not authorized to view this conversation.', 403);
  }
  const messages = await ChatMessage.find({ conversationId }).sort({ createdAt: 1 });
  return { conversation, messages };
};
