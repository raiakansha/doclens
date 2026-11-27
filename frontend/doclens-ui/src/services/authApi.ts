import api from './api';
import type { LoginRequest, LoginResponse, RegisterRequest, UserDto } from '../types';

export const authApi = {
  login: (payload: LoginRequest): Promise<LoginResponse> =>
    api.post<LoginResponse>('/auth/login', payload).then((r) => r.data),

  register: (payload: RegisterRequest): Promise<UserDto> =>
    api.post<UserDto>('/auth/register', payload).then((r) => r.data),
};
