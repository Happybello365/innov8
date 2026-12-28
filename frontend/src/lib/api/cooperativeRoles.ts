import { request } from "./client";

export type CooperativeRole = "ADMIN" | "TREASURER" | "MEMBER" | "VIEWER";

export const COOPERATIVE_ROLES: CooperativeRole[] = [
  "ADMIN",
  "TREASURER",
  "MEMBER",
  "VIEWER",
];

export interface CooperativeMember {
  id: string;
  walletAddress: string;
  displayName: string;
  role: CooperativeRole;
  updatedAt: string;
}

export interface CooperativeMemberListResponse {
  members: CooperativeMember[];
}

export interface UpdateMemberRoleRequest {
  role: CooperativeRole;
}

export const cooperativeRolesApi = {
  list: (token: string) =>
    request<CooperativeMemberListResponse>("/cooperative/members", { token }),
  updateRole: (
    token: string,
    memberId: string,
    payload: UpdateMemberRoleRequest,
  ) =>
    request<CooperativeMember>(
      `/cooperative/members/${encodeURIComponent(memberId)}/role`,
      { method: "PATCH", token, body: JSON.stringify(payload) },
    ),
};
