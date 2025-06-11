// libs/ngx-auth/src/lib/providers/auth.initializer.ts
import { AuthService } from '../service/auth/auth.service';
import { firstValueFrom } from 'rxjs';

export function initializeAuth(authService: AuthService) {
    return () => firstValueFrom(authService.initializeAuth());
}
