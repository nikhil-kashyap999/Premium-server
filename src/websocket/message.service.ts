import { Model, Types } from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';
import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { getConversationId } from 'src/utils/getConversationid';
import { Message, MessageDocument, MessageType, StatusType } from './schema/message.schema';
import { Conversation, ConversationDocument } from './schema/conversations.schema';


type PayloadType = {
  messageid: string;
  message: string;
  receiverid: string;
  conversationid: string;
  messageType?: MessageType;
};

@Injectable()
export class MessageService {
  constructor(@InjectModel(Message.name) private readonly messageModal: Model<MessageDocument>,
    @InjectModel(Conversation.name) private readonly convoModal: Model<ConversationDocument>) { }

  async Save(
    senderid: string,
    payload: PayloadType,
    isReceiverOnline?: boolean,

  ): Promise<MessageDocument> {
    const isDelivered = isReceiverOnline;
    try {
      const conversation = getConversationId(senderid, payload.receiverid);
      const conversationId = await this.convoModal.findOne({ directKey: conversation });
      return await this.messageModal.create({
        senderId: senderid,
        message: payload.message,
        messageId: payload.messageid,
        receiverId: payload.receiverid,
        conversationId: conversationId?._id,
        status: isDelivered ? "Delivered" : "Sent",
        ...(isDelivered && { deliveredAt: new Date() }),
      })
    } catch (err: any) {
      if (err.code === 11000) {
        const existing = await this.messageModal.findOne({ messageId: payload.messageid });
        if (existing) return existing;
      }
      throw err;
    }
  }

  async updateMessageStatus(msgid: string, status: StatusType): Promise<MessageDocument> {
    try {
      const message = await this.messageModal
        .findOneAndUpdate(
          { messageId: msgid },
          { status },
          { returnDocument: "after" },
        )
        .lean();
      if (!message) throw new Error("Message not available");
      return message;
    } catch (err) {
      throw err;
    }
  }
  async getUnreadMessageCountForContact(contactid: string) {
    try {
      const unreadMessages = await this.messageModal.find({ senderId: contactid, status: "Sent" });
      console.log("unreadMessages : ", unreadMessages);
    } catch (error) {
      throw error;
    }
  }

  async markMessagesAsSeen(userId: string, senderId: string, messageIds: string[]) {
    const now = new Date();

    const result = await this.messageModal.updateMany({
      _id: { $in: messageIds.map(id => new Types.ObjectId(id)) },
      receiverId: new Types.ObjectId(userId),
      senderId: new Types.ObjectId(senderId),
      status: { $in: [StatusType.Sent, StatusType.Delivered] },
    }, { $set: { status: StatusType.Seen, seenAt: now } }
    );

    return { modifidedCount: result.modifiedCount, seenAt: now };
  }
  async getMessageHistory(
    directKey: string,
    userId: string,
    limit = 50,
    before?: string,
  ) {
    const conversation = await this.convoModal.findOne({ directKey, participants: new Types.ObjectId(userId) }).select('_id')
      .lean();

    if (!conversation) {
      // Not found aur forbidden dono ke liye same error, taaki directKey exist karta hai ya nahi, yeh leak na ho
      throw new NotFoundException('Conversation not found');
    }

    const query: Record<string, any> = {
      conversationId: conversation._id,
      deleted: { $ne: true },
    };

    if (before) {
      const cursorMessage = await this.messageModal
        .findOne({ messageId: before, conversationId: conversation._id })
        .select('_id createdAt')
        .lean();

      if (!cursorMessage) {
        // cursor server par mila hi nahi (abhi save nahi hua, ya galat conversation ka hai)
        throw new BadRequestException('Cursor message not found');
      }

      query.$or = [
        { createdAt: { $lt: cursorMessage.createdAt } },
        { createdAt: cursorMessage.createdAt, _id: { $lt: cursorMessage._id } },
      ];
    }

    const messages = await this.messageModal
      .find(query)
      .sort({ createdAt: -1, _id: -1 })
      .limit(limit)
      .lean();

    return messages.reverse();
  }

  async getMessagesAfter(
    directKey: string,
    userId: string,
    limit = 50,
    after?: string, // client ke paas jo latest synced message hai uska messageId
  ) {

    console.log("directkey : ", directKey);
    console.log("after : ", after);
    const conversation = await this.convoModal
      .findOne({ directKey, participants: new Types.ObjectId(userId) })
      .select('_id')
      .lean();

    if (!conversation) throw new NotFoundException('Conversation not found');

    const query: Record<string, any> = {
      conversationId: conversation._id,
      deleted: { $ne: true },
    };

    if (after) {
      const cursor = await this.messageModal
        .findOne({ messageId: after, conversationId: conversation._id })
        .select('_id createdAt')
        .lean();

      console.log("cursor : ", cursor);
      if (!cursor) {
        // cursor server par nahi mila: client ko batao ki full reload kare
        throw new BadRequestException('Cursor message not found');
      }

      query.$or = [
        { createdAt: { $gt: cursor.createdAt } },
        { createdAt: cursor.createdAt, _id: { $gt: cursor._id } },
      ];
    }

    const rows = await this.messageModal
      .find(query)
      .sort({ createdAt: 1, _id: 1 }) // oldest -> newest, seedha chronological
      .limit(limit + 1)
      .lean();

    const hasMore = rows.length > limit;
    const items = hasMore ? rows.slice(0, limit) : rows;

    return {
      items,
      hasMore,
      nextCursor: items.length ? items[items.length - 1].messageId : after ?? null,
    };
  }
}