import { IsNumber, IsOptional, IsString, Matches } from 'class-validator';

export class LinePatchDto {
  @IsOptional() @IsString() qty?: string;
  @IsOptional() @IsNumber() price?: number;
}

/** полное редактирование наряда — только ADMIN (см. OrdersExtraService.editOrder) */
export class EditOrderDto {
  @IsOptional() @Matches(/^\d{4}-\d{2}$/, { message: 'period: формат YYYY-MM' }) period?: string;
  @IsOptional() objectId?: string | null;
  @IsOptional() ipId?: string | null;
  @IsOptional() @IsString() note?: string;
}
