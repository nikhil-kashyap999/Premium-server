import { IsOptional, IsInt, Min, Max, IsNotEmpty, IsString, MinLength } from 'class-validator';
import { Type } from 'class-transformer';

export class MessageHistoryDto {
    @IsOptional()
    before?: string;

    @IsOptional()
    after?: string; // pichle page ka sabse purana message _id

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    @Max(100)
    limit: number = 20;

    @IsString()
    @IsNotEmpty()
    @MinLength(10)
    conversationId!: string;
}