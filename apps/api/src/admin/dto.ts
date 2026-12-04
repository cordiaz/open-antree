import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { TIME_OF_DAY } from '../queue/opening-hours.js';

const NOT_BLANK = /\S/;
const PREFIX = /^[A-Z]{1,4}$/;
const PREFIX_MESSAGE = 'ticketPrefix must be 1-4 capital letters, e.g. A';

export class UpdateTenantDto {
  @IsString()
  @Matches(NOT_BLANK, { message: 'name must not be empty' })
  @MaxLength(100)
  name: string;
}

export class CreateBranchDto {
  @IsString()
  @Matches(NOT_BLANK, { message: 'name must not be empty' })
  @MaxLength(100)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  address?: string;

  // Opening hours, "HH:MM"; set both, or null both for always open.
  @IsOptional()
  @Matches(TIME_OF_DAY, { message: 'opensAt must be HH:MM' })
  opensAt?: string | null;

  @IsOptional()
  @Matches(TIME_OF_DAY, { message: 'closesAt must be HH:MM' })
  closesAt?: string | null;
}

export class UpdateBranchDto {
  @IsOptional()
  @IsString()
  @Matches(NOT_BLANK, { message: 'name must not be empty' })
  @MaxLength(100)
  name?: string;

  // An empty string clears it.
  @IsOptional()
  @IsString()
  @MaxLength(300)
  address?: string;

  // Opening hours, "HH:MM"; set both, or null both for always open.
  @IsOptional()
  @Matches(TIME_OF_DAY, { message: 'opensAt must be HH:MM' })
  opensAt?: string | null;

  @IsOptional()
  @Matches(TIME_OF_DAY, { message: 'closesAt must be HH:MM' })
  closesAt?: string | null;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class CreateServiceDto {
  @IsUUID()
  branchId: string;

  @IsString()
  @Matches(NOT_BLANK, { message: 'name must not be empty' })
  @MaxLength(100)
  name: string;

  @Matches(PREFIX, { message: PREFIX_MESSAGE })
  ticketPrefix: string;

  @IsInt()
  @Min(1)
  @Max(480)
  avgServiceMinutes: number;

  // Fixed session length (e.g. table rental); null removes it.
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(720)
  sessionMinutes?: number | null;
}

export class UpdateServiceDto {
  @IsOptional()
  @IsString()
  @Matches(NOT_BLANK, { message: 'name must not be empty' })
  @MaxLength(100)
  name?: string;

  // Applies to new tickets; existing codes stay as issued.
  @IsOptional()
  @Matches(PREFIX, { message: PREFIX_MESSAGE })
  ticketPrefix?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(480)
  avgServiceMinutes?: number;

  // Fixed session length (e.g. table rental); null removes it.
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(720)
  sessionMinutes?: number | null;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class CreateCounterDto {
  @IsUUID()
  branchId: string;

  @IsString()
  @Matches(NOT_BLANK, { message: 'name must not be empty' })
  @MaxLength(50)
  name: string;
}

export class UpdateCounterDto {
  @IsOptional()
  @IsString()
  @Matches(NOT_BLANK, { message: 'name must not be empty' })
  @MaxLength(50)
  name?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class CreateUserDto {
  @IsEmail()
  @MaxLength(254)
  email: string;

  @IsString()
  @Matches(NOT_BLANK, { message: 'name must not be empty' })
  @MaxLength(100)
  name: string;

  @IsIn(['admin', 'operator'])
  role: 'admin' | 'operator';

  // Required for operators, ignored for admins.
  @IsOptional()
  @IsUUID()
  branchId?: string;

  @IsString()
  @MinLength(8)
  @MaxLength(200)
  password: string;
}

export class UpdateUserDto {
  @IsOptional()
  @IsString()
  @Matches(NOT_BLANK, { message: 'name must not be empty' })
  @MaxLength(100)
  name?: string;

  @IsOptional()
  @IsIn(['admin', 'operator'])
  role?: 'admin' | 'operator';

  // Moves an operator to another branch.
  @IsOptional()
  @IsUUID()
  branchId?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  // Setting a new password ends the user's other sessions.
  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(200)
  password?: string;
}
