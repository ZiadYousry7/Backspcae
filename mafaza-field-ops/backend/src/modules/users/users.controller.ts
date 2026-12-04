import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser, RequirePermissions } from '../../common/auth/decorators';
import { UserStatus } from '../../database/entities';
import { AssignAreaDto, CreateUserDto, ReasonDto, ResetPasswordDto, UpdateUserDto, UserQuery } from './users.dto';
import { UsersService } from './users.service';

@ApiTags('users') @ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(private users: UsersService) {}

  @Get() @RequirePermissions('users.view')
  list(@Query() q: UserQuery, @CurrentUser() u: AuthUser) { return this.users.list(q, u); }

  @Get('supervisors') @RequirePermissions('users.view')
  supervisors() { return this.users.supervisors(); }

  @Get(':id') @RequirePermissions('users.view')
  get(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.users.get(id, u); }

  @Get(':id/login-history') @RequirePermissions('users.view')
  loginHistory(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.users.loginHistory(id, u); }

  @Post() @RequirePermissions('users.create')
  create(@Body() dto: CreateUserDto, @CurrentUser() u: AuthUser) { return this.users.create(dto, u); }

  @Patch(':id') @RequirePermissions('users.update')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateUserDto, @CurrentUser() u: AuthUser) { return this.users.update(id, dto, u); }

  @Post(':id/disable') @RequirePermissions('users.disable')
  disable(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ReasonDto, @CurrentUser() u: AuthUser) { return this.users.setStatus(id, UserStatus.DISABLED, u, dto.reason); }

  @Post(':id/enable') @RequirePermissions('users.disable')
  enable(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.users.setStatus(id, UserStatus.ACTIVE, u); }

  @Post(':id/unlock') @RequirePermissions('users.update')
  unlock(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.users.setStatus(id, UserStatus.ACTIVE, u, 'unlock'); }

  @Post(':id/reset-password') @RequirePermissions('users.update')
  resetPassword(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ResetPasswordDto, @CurrentUser() u: AuthUser) { return this.users.resetPassword(id, u, dto.password); }

  @Post(':id/areas') @RequirePermissions('users.update', 'areas.manage')
  assignArea(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AssignAreaDto, @CurrentUser() u: AuthUser) { return this.users.assignArea(null, id, dto, u); }

  @Delete('assignments/:assignmentId') @RequirePermissions('users.update', 'areas.manage')
  unassign(@Param('assignmentId', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.users.unassignArea(id, u); }
}
