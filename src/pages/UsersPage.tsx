import { useCallback, useEffect, useId, useState, type FormEvent } from "react";
import { Eye, EyeOff, KeyRound, Trash2, UserPlus } from "lucide-react";
import { api, ApiError } from "../api";
import { ModalDialog } from "../components/ModalDialog";
import type { ManagedUser, UserRole } from "../types";

interface UsersPageProps {
  token: string;
  currentUsername: string;
  onUnauthorized: () => void;
}

export function UsersPage({
  token,
  currentUsername,
  onUnauthorized,
}: UsersPageProps) {
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [roleDrafts, setRoleDrafts] = useState<Record<number, UserRole>>({});
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Create user modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newUsername, setNewUsername] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [newRole, setNewRole] = useState<UserRole>("technician");
  const [createError, setCreateError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  // Reset password modal
  const [resetTarget, setResetTarget] = useState<ManagedUser | null>(null);
  const [resetPassword, setResetPassword] = useState("");
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetting, setResetting] = useState(false);

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<ManagedUser | null>(null);
  const [deleting, setDeleting] = useState(false);

  const tableHeadingId = useId();
  const createUsernameId = useId();
  const createPasswordId = useId();
  const createRoleId = useId();
  const resetPasswordId = useId();

  const loadUsers = useCallback(async () => {
    try {
      const list = await api.getUsers(token);
      setUsers(list);
      const drafts: Record<number, UserRole> = {};
      for (const u of list) drafts[u.id] = u.role;
      setRoleDrafts(drafts);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to load users.",
      });
    } finally {
      setLoading(false);
    }
  }, [token, onUnauthorized]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  async function handleCreateUser(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!newUsername.trim() || !newPassword) {
      setCreateError("Username and password are required.");
      return;
    }

    setCreating(true);
    setCreateError(null);
    try {
      const created = await api.createUser(token, {
        username: newUsername.trim(),
        password: newPassword,
        role: newRole,
      });
      setCreateOpen(false);
      setNotice({
        type: "success",
        text: `Created user '${created.username}' with role '${created.role}'.`,
      });
      await loadUsers();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setCreateError(err instanceof Error ? err.message : "Failed to create user.");
    } finally {
      setCreating(false);
    }
  }

  async function handleApplyRole(user: ManagedUser) {
    const targetRole = roleDrafts[user.id];
    if (!targetRole || targetRole === user.role) return;

    try {
      const updated = await api.updateUser(token, user.id, { role: targetRole });
      setNotice({
        type: "success",
        text: `Updated '${updated.username}' role to '${updated.role}'.`,
      });
      await loadUsers();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to update role.",
      });
      setRoleDrafts((prev) => ({ ...prev, [user.id]: user.role }));
    }
  }

  async function handleResetPassword(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!resetTarget || !resetPassword) {
      setResetError("Enter a new password.");
      return;
    }
    setResetting(true);
    setResetError(null);
    try {
      const res = await api.resetUserPassword(
        token,
        resetTarget.id,
        resetPassword
      );
      setResetTarget(null);
      setResetPassword("");
      setNotice({ type: "success", text: res.detail });
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setResetError(
        err instanceof Error ? err.message : "Failed to reset password."
      );
    } finally {
      setResetting(false);
    }
  }

  async function handleDeleteUser() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.deleteUser(token, deleteTarget.id);
      const removedName = deleteTarget.username;
      setDeleteTarget(null);
      setNotice({
        type: "success",
        text: `Removed warehouse access for '${removedName}'.`,
      });
      await loadUsers();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setDeleteTarget(null);
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to remove user.",
      });
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1 id="page-heading" tabIndex={-1} className="page-title">
            User Administration
          </h1>
          <p className="page-subtitle">
            Create accounts, assign warehouse roles, reset passwords, and remove access
          </p>
        </div>

        <button
          type="button"
          className="btn btn-primary"
          onClick={() => {
            setNewUsername("");
            setNewPassword("");
            setNewRole("technician");
            setCreateError(null);
            setShowNewPassword(false);
            setCreateOpen(true);
          }}
        >
          <UserPlus size={16} aria-hidden="true" />
          <span>Create User</span>
        </button>
      </div>

      {notice && (
        <div
          className={`alert ${
            notice.type === "success" ? "alert-success" : "alert-error"
          }`}
          role={notice.type === "error" ? "alert" : "status"}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            className="alert-dismiss"
            aria-label="Dismiss message"
            onClick={() => setNotice(null)}
          >
            Dismiss
          </button>
        </div>
      )}

      <section className="panel" aria-labelledby={tableHeadingId}>
        <h2 id={tableHeadingId} className="section-heading">
          Warehouse Accounts
        </h2>

        {loading ? (
          <p className="muted-text">Loading users…</p>
        ) : (
          <div
            tabIndex={0}
            role="region"
            aria-labelledby={tableHeadingId}
            className="table-wrapper"
          >
            <table className="data-table users-table">
              <caption className="visually-hidden">
                Warehouse user accounts and roles
              </caption>
              <thead>
                <tr>
                  <th scope="col">Username</th>
                  <th scope="col">Role</th>
                  <th scope="col">Status</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((user) => {
                  const isSelf = user.username === currentUsername;
                  const draftRole = roleDrafts[user.id] ?? user.role;
                  const roleChanged = draftRole !== user.role;

                  return (
                    <tr key={user.id} data-testid={`user-row-${user.username}`}>
                      <th scope="row">
                        <span className="mono">{user.username}</span>
                        {isSelf && <span className="self-tag">You</span>}
                      </th>
                      <td data-label="Role">
                        <div className="role-edit-group">
                          <select
                            aria-label={`Role for ${user.username}`}
                            value={draftRole}
                            disabled={isSelf}
                            onChange={(e) =>
                              setRoleDrafts((prev) => ({
                                ...prev,
                                [user.id]: e.target.value as UserRole,
                              }))
                            }
                          >
                            <option value="technician">Technician</option>
                            <option value="auditor">Auditor</option>
                            <option value="admin">Admin</option>
                          </select>
                          {roleChanged && (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => handleApplyRole(user)}
                            >
                              Save
                            </button>
                          )}
                        </div>
                      </td>
                      <td data-label="Status">
                        <span
                          className={`status-badge ${
                            user.is_active ? "badge-free" : "badge-occupied"
                          }`}
                        >
                          {user.is_active ? "Active" : "Disabled"}
                        </span>
                      </td>
                      <td data-label="Actions">
                        <div className="row-actions">
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => {
                              setResetTarget(user);
                              setResetPassword("");
                              setResetError(null);
                              setShowResetPassword(false);
                            }}
                          >
                            <KeyRound size={14} aria-hidden="true" />
                            <span>Reset password</span>
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            disabled={isSelf}
                            onClick={() => setDeleteTarget(user)}
                          >
                            <Trash2 size={14} aria-hidden="true" />
                            <span>Remove</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Create User Modal */}
      <ModalDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        titleId="create-user-title"
        title="Create User"
        subtitle="Add a new warehouse account and assign its role."
      >
        <form onSubmit={handleCreateUser} className="stack-md" noValidate>
          {createError && (
            <div className="alert alert-error" role="alert">
              {createError}
            </div>
          )}

          <div className="field">
            <label htmlFor={createUsernameId}>
              Username <span aria-hidden="true">*</span>
            </label>
            <input
              id={createUsernameId}
              name="username"
              type="text"
              autoFocus
              required
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              value={newUsername}
              onChange={(e) => setNewUsername(e.target.value)}
            />
          </div>

          <div className="field">
            <div className="field-label-row">
              <label htmlFor={createPasswordId}>
                Password <span aria-hidden="true">*</span>
              </label>
              <button
                type="button"
                className="text-toggle-btn"
                aria-pressed={showNewPassword}
                aria-label={showNewPassword ? "Hide password" : "Show password"}
                onClick={() => setShowNewPassword((p) => !p)}
              >
                {showNewPassword ? (
                  <>
                    <EyeOff size={15} aria-hidden="true" />
                    <span>Hide</span>
                  </>
                ) : (
                  <>
                    <Eye size={15} aria-hidden="true" />
                    <span>Show</span>
                  </>
                )}
              </button>
            </div>
            <input
              id={createPasswordId}
              name="password"
              type={showNewPassword ? "text" : "password"}
              autoComplete="new-password"
              minLength={8}
              required
              aria-describedby={`${createPasswordId}-hint`}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
            <span id={`${createPasswordId}-hint`} className="field-hint">
              Minimum 8 characters.
            </span>
          </div>

          <div className="field">
            <label htmlFor={createRoleId}>
              Role <span aria-hidden="true">*</span>
            </label>
            <select
              id={createRoleId}
              name="role"
              value={newRole}
              onChange={(e) => setNewRole(e.target.value as UserRole)}
            >
              <option value="technician">Technician (Load &amp; Unload)</option>
              <option value="auditor">Auditor (Read-only &amp; Dashboard)</option>
              <option value="admin">Admin (Full access)</option>
            </select>
          </div>

          <div className="dialog-actions">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setCreateOpen(false)}
              disabled={creating}
            >
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={creating}>
              {creating ? "Creating…" : "Create User"}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Reset Password Modal */}
      <ModalDialog
        open={Boolean(resetTarget)}
        onClose={() => setResetTarget(null)}
        titleId="reset-password-title"
        title="Reset Password"
        subtitle={
          resetTarget ? `Set a new password for '${resetTarget.username}'.` : undefined
        }
      >
        <form onSubmit={handleResetPassword} className="stack-md" noValidate>
          {resetError && (
            <div className="alert alert-error" role="alert">
              {resetError}
            </div>
          )}

          <div className="field">
            <div className="field-label-row">
              <label htmlFor={resetPasswordId}>
                New password <span aria-hidden="true">*</span>
              </label>
              <button
                type="button"
                className="text-toggle-btn"
                aria-pressed={showResetPassword}
                aria-label={showResetPassword ? "Hide password" : "Show password"}
                onClick={() => setShowResetPassword((p) => !p)}
              >
                {showResetPassword ? (
                  <>
                    <EyeOff size={15} aria-hidden="true" />
                    <span>Hide</span>
                  </>
                ) : (
                  <>
                    <Eye size={15} aria-hidden="true" />
                    <span>Show</span>
                  </>
                )}
              </button>
            </div>
            <input
              id={resetPasswordId}
              name="password"
              type={showResetPassword ? "text" : "password"}
              autoFocus
              autoComplete="new-password"
              minLength={8}
              required
              aria-describedby={`${resetPasswordId}-hint`}
              value={resetPassword}
              onChange={(e) => setResetPassword(e.target.value)}
            />
            <span id={`${resetPasswordId}-hint`} className="field-hint">
              Minimum 8 characters. Active tokens for this user will be revoked.
            </span>
          </div>

          <div className="dialog-actions">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setResetTarget(null)}
              disabled={resetting}
            >
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={resetting}>
              {resetting ? "Updating…" : "Update Password"}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Remove User Access Confirmation Modal */}
      <ModalDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        titleId="remove-user-title"
        title="Remove User Access"
        lightDismiss
      >
        {deleteTarget && (
          <div className="stack-md">
            <p className="inspector-note">
              Remove warehouse access for{" "}
              <strong className="mono">{deleteTarget.username}</strong> (
              {deleteTarget.role})? Their active session tokens will be revoked and
              the account will be removed.
            </p>
            <div className="dialog-actions">
              <button
                type="button"
                className="btn btn-secondary"
                autoFocus
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={handleDeleteUser}
                disabled={deleting}
              >
                {deleting ? "Removing…" : "Remove Access"}
              </button>
            </div>
          </div>
        )}
      </ModalDialog>
    </div>
  );
}
