import { Body, Controller, Get, Patch, Query, Req, UseGuards } from '@nestjs/common';
import { MessageService } from '../message.service';
import { JwtAuthGuard } from 'src/common-auth/guards/jwt-auth.guard';
import { MarkSeenDto } from '../dto/Mark-seen.dto';
import { ConversationService } from '../conversation.service';
import { MessageHistoryDto } from '../dto/MessageHistory.dto';

@Controller('message')
export class SocketController {
    constructor(private readonly messageService: MessageService, private readonly conversationService: ConversationService) { }

    @Patch('seen')
    @UseGuards(JwtAuthGuard)
    async markSeen(@Req() req, @Body() dto: MarkSeenDto) {
        return this.messageService.markMessagesAsSeen(req.user.userId || req.user.id, dto.senderId, dto.messageIds);
    }

    @Get('history')
    @UseGuards(JwtAuthGuard)
    async getMessageHistory(
        @Req() req,
        @Query() dto: MessageHistoryDto,
    ) {
        const safeLimit = Math.min(Math.max(Number(dto.limit) || 50, 1), 100);
        return this.messageService.getMessageHistory(dto.conversationId, req.user.id || req.user.userId, safeLimit, dto.before);
    }
    @Get('after')
    @UseGuards(JwtAuthGuard)
    async getMessagesAfter(
        @Req() req,
        @Query() dto: MessageHistoryDto,
    ) {
        const safeLimit = Math.min(Math.max(Number(dto.limit) || 50, 1), 100);
        return this.messageService.getMessagesAfter(dto.conversationId, req.user.id || req.user.userId, safeLimit, dto.before);
    }
}
