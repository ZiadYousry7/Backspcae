import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AllowPendingPassword, AuthUser, CurrentUser, Public, ReqMeta, RequestMeta } from '../../common/auth/decorators';
import { AuthService } from './auth.service';
import { ChangePasswordDto, LoginDto, RefreshDto } from './auth.dto';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private auth: AuthService) {}

  /** Web: username + password. Mobile: additionally device, GPS, integrity signals; validated server-side. */
  @Public() @Throttle({ default: { limit: parseInt(process.env.LOGIN_RATE_LIMIT ?? '10', 10), ttl: 60_000 } }) @Post('login') @HttpCode(200)
  login(@Body() dto: LoginDto, @ReqMeta() m: RequestMeta) {
    return this.auth.login(dto, m);
  }

  @Public() @Throttle({ default: { limit: 30, ttl: 60_000 } }) @Post('refresh') @HttpCode(200)
  refresh(@Body() dto: RefreshDto, @ReqMeta() m: RequestMeta) {
    return this.auth.refresh(dto.refreshToken, m);
  }

  @ApiBearerAuth() @AllowPendingPassword() @Post('logout') @HttpCode(200)
  logout(@CurrentUser() u: AuthUser, @ReqMeta() m: RequestMeta) {
    return this.auth.logout(u.id, u.familyId, m);
  }

  @ApiBearerAuth() @AllowPendingPassword() @Get('me')
  me(@CurrentUser() u: AuthUser) {
    return this.auth.profile(u.id);
  }

  @ApiBearerAuth() @AllowPendingPassword() @Post('change-password') @HttpCode(200)
  changePassword(@CurrentUser() u: AuthUser, @Body() dto: ChangePasswordDto) {
    return this.auth.changePassword(u.id, dto.currentPassword, dto.newPassword);
  }
}
