import { ArrayNotEmpty, IsArray, IsMongoId } from "class-validator";

export class MarkSeenDto {
    @IsMongoId()
    senderId!: string;

    @IsArray()
    @ArrayNotEmpty()
    @IsMongoId({ each: true })
    messageIds!: string[];
}