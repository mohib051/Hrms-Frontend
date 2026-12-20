export function can(identity, permission, scope) {
  return Boolean(identity?.permissions?.some((grant) => grant.permission === permission && (!scope || grant.scope === scope)));
}
