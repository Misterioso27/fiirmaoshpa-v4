async function buildEnrichedUser(authUser) {
  if (!authUser) return null

  let profile = null
  try {
    const { data, error } = await supabase
      .from('profiles')
      .select('*, roles(id, code, name, permissions), companies(id, name), branches(id, name)')
      .eq('id', authUser.id)
      .maybeSingle()

    if (error) {
      // Fallback si el join de roles falla por RLS/relación
      const { data: baseProfile } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', authUser.id)
        .maybeSingle()
      profile = baseProfile || null
    } else {
      profile = data || null
    }
  } catch (e) {
    console.error('Error cargando perfil:', e)
  }

  // Si hay role_id pero no vino el objeto roles, consultarlo directo
  let roleRow = profile?.roles || null
  if (!roleRow && profile?.role_id) {
    try {
      const { data: r } = await supabase
        .from('roles')
        .select('id, code, name, permissions')
        .eq('id', profile.role_id)
        .maybeSingle()
      roleRow = r || null
    } catch (_) {}
  }

  const isSuperAdminEmail =
    (authUser.email || '').toLowerCase() === 'delossantos.perez27@gmail.com'

  const rawCode = (
    roleRow?.code ||
    profile?.role_code ||
    (isSuperAdminEmail ? 'super_admin' : profile?.role_id ? 'employee' : 'pending')
  ).toLowerCase()

  const profilePerms = normalizePerms(profile?.permissions)
  const rolePerms = normalizePerms(roleRow?.permissions)
  const effectivePermissions = profilePerms || rolePerms || null

  const roleObj = {
    id: roleRow?.id || profile?.role_id || null,
    code: rawCode,
    name:
      roleRow?.name ||
      (rawCode === 'super_admin' ? 'Super Admin' : ROLE_LABELS[rawCode] || rawCode),
    permissions: effectivePermissions,
  }

  let linkedClient = null
  try {
    linkedClient = await db.getClientByUserId(authUser.id, authUser.email)
  } catch (e) {
    console.error('Error vinculando cliente:', e)
  }

  const companyObj = profile?.companies || {
    id: profile?.company_id || DEFAULT_COMPANY.id,
    name: DEFAULT_COMPANY.name,
  }

  const branchObj = profile?.branches || {
    id: profile?.branch_id || DEFAULT_BRANCH.id,
    name: DEFAULT_BRANCH.name,
  }

  return {
    id: authUser.id,
    email: authUser.email,
    full_name:
      profile?.full_name ||
      (isSuperAdminEmail ? 'César De Los Santos' : '') ||
      (linkedClient
        ? `${linkedClient.first_name || ''} ${linkedClient.last_name || ''}`.trim()
        : '') ||
      authUser.email?.split('@')[0] ||
      'Usuario',
    role: roleObj,
    company: companyObj,
    branch: branchObj,
    client: linkedClient,
  }
}
