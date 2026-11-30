export type User = {
  id: number
  name: string
  username: string
  role: 'admin' | 'surveyor'
  must_change_password: boolean
}

export type LoginResponse = { access_token: string; token_type: string; user: User }
