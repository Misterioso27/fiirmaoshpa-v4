import { createClient as createSupabaseClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || ''
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || ''

export const supabase = createSupabaseClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
  },
})

const CURRENCY_SYMBOLS = {
  DOP: 'RD$',
  BRL: 'R$',
  USD: '$',
  EUR: '€',
  GBP: '£',
}

export function fmt(amount, currency = 'DOP') {
  const sym = CURRENCY_SYMBOLS[currency] || CURRENCY_SYMBOLS.DOP
  const num = parseFloat(amount || 0)
  return `${sym} ${num.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

export function fmtDate(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  return date.toLocaleDateString('es-DO', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

function buildPagination(count = 0, page = 1, limit = 20) {
  const total = count || 0
  return {
    total,
    page,
    limit,
    pages: Math.max(1, Math.ceil(total / limit)),
  }
}

export const db = {
  async getClientByUserId(userId, email = '') {
    if (userId) {
      const { data: byUid } = await supabase
        .from('clients')
        .select('id, client_code, first_name, last_name, phone_primary, email, status, user_id')
        .eq('user_id', userId)
        .limit(1)
        .maybeSingle()
      if (byUid) return byUid
    }

    const cleanEmail = (email || '').trim().toLowerCase()
    if (cleanEmail) {
      const { data: byEmail } = await supabase
        .from('clients')
        .select('id, client_code, first_name, last_name, phone_primary, email, status, user_id')
        .ilike('email', cleanEmail)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()
      if (byEmail) {
        if (userId && !byEmail.user_id) {
          await supabase.from('clients').update({ user_id: userId }).eq('id', byEmail.id)
        }
        return { ...byEmail, user_id: userId || byEmail.user_id }
      }
    }

    return null
  },

  async getClients({ page = 1, limit = 20, search = '', status = '', companyId } = {}) {
    let q = supabase
      .from('clients')
      .select('*', { count: 'exact' })
      .order('created_at', { ascending: false })

    if (companyId) q = q.eq('company_id', companyId)
    if (status) q = q.eq('status', status)

    if (search && search.trim()) {
      const s = search.trim().replace(/%/g, '')
      q = q.or(
        `first_name.ilike.%${s}%,last_name.ilike.%${s}%,national_id.ilike.%${s}%,client_code.ilike.%${s}%,email.ilike.%${s}%`
      )
    }

    const from = (page - 1) * limit
    const { data, count, error } = await q.range(from, from + limit - 1)
    if (error) throw new Error(error.message)

    return {
      clients: data || [],
      pagination: buildPagination(count, page, limit),
    }
  },

  async createClient(payload, companyId, branchId, createdBy) {
    const code = `CL-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`
    const { data, error } = await supabase
      .from('clients')
      .insert({
        ...payload,
        client_code: payload.client_code || code,
        company_id: companyId,
        branch_id: branchId || null,
        status: payload.status || 'active',
        kyc_status: payload.kyc_status || 'pending',
        risk_level: payload.risk_level || 'low',
        internal_score: payload.internal_score ?? 650,
        created_by: createdBy || null,
      })
      .select()
      .single()

    if (error) throw new Error(error.message)
    return data
  },

  async updateClient(id, payload, companyId) {
    const cleanPayload = { ...payload }
    delete cleanPayload.id
    delete cleanPayload.created_at
    cleanPayload.updated_at = new Date().toISOString()

    let q = supabase.from('clients').update(cleanPayload).eq('id', id)
    if (companyId) q = q.eq('company_id', companyId)
    const { data, error } = await q.select().single()
    if (error) throw new Error(error.message)
    return data
  },

  async deleteClient(id, companyId) {
    const childTables = [
      'client_beneficiaries',
      'client_documents',
      'client_interactions',
      'client_references',
    ]
    await Promise.allSettled(
      childTables.map((tbl) => supabase.from(tbl).delete().eq('client_id', id))
    )
    let q = supabase.from('clients').delete().eq('id', id)
    if (companyId) q = q.eq('company_id', companyId)
    const { error } = await q
    if (error) throw new Error(error.message)
    return true
  },

  async getLoanApplications({ page = 1, limit = 20, status = '', companyId, clientId = null } = {}) {
    let q = supabase
      .from('loan_applications')
      .select('*, clients(id, first_name, last_name, client_code, national_id, address, city)', {
        count: 'exact',
      })
      .order('created_at', { ascending: false })

    if (companyId) q = q.eq('company_id', companyId)
    if (clientId) q = q.eq('client_id', clientId)
    if (status) q = q.eq('status', status)

    const from = (page - 1) * limit
    const { data, count, error } = await q.range(from, from + limit - 1)
    if (error) throw new Error(error.message)

    return {
      applications: data || [],
      pagination: buildPagination(count, page, limit),
    }
  },

  async createLoanApplication(payload, companyId, branchId, createdBy) {
    const code = `SOL-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`
    const { data, error } = await supabase
      .from('loan_applications')
      .insert({
        ...payload,
        application_code: payload.application_code || code,
        company_id: companyId,
        branch_id: branchId || null,
        created_by: createdBy || null,
      })
      .select()
      .single()

    if (error) throw new Error(error.message)
    return data
  },

  async getLoans({ page = 1, limit = 20, status = '', companyId, clientId = null } = {}) {
    let q = supabase
      .from('loans')
      .select('*, clients(id, first_name, last_name, client_code, phone_primary)', {
        count: 'exact',
      })
      .order('created_at', { ascending: false })

    if (companyId) q = q.eq('company_id', companyId)
    if (clientId) q = q.eq('client_id', clientId)
    if (status) q = q.eq('status', status)

    const from = (page - 1) * limit
    const { data, count, error } = await q.range(from, from + limit - 1)
    if (error) throw new Error(error.message)

    return {
      loans: data || [],
      pagination: buildPagination(count, page, limit),
    }
  },

  async getInvestments({ page = 1, limit = 20, status = '', companyId, clientId = null } = {}) {
    let q = supabase
      .from('investments')
      .select('*, clients(id, first_name, last_name, client_code)', { count: 'exact' })
      .order('created_at', { ascending: false })

    if (companyId) q = q.eq('company_id', companyId)
    if (clientId) q = q.eq('client_id', clientId)
    if (status) q = q.eq('status', status)

    const from = (page - 1) * limit
    const { data, count, error } = await q.range(from, from + limit - 1)
    if (error) throw new Error(error.message)

    return {
      investments: data || [],
      pagination: buildPagination(count, page, limit),
    }
  },

  async createInvestment(payload, companyId, branchId, createdBy) {
    const { data, error } = await supabase
      .from('investments')
      .insert({
        ...payload,
        company_id: companyId,
        branch_id: branchId || null,
        created_by: createdBy || null,
      })
      .select()
      .single()

    if (error) throw new Error(error.message)
    return data
  },

  async getCollections({ tab = 'overdue', page = 1, limit = 20, search = '', companyId, clientId = null } = {}) {
    let q = supabase
      .from('loans')
      .select('*, clients(id, first_name, last_name, client_code, phone_primary)', {
        count: 'exact',
      })
      .order('created_at', { ascending: false })

    if (companyId) q = q.eq('company_id', companyId)
    if (clientId) q = q.eq('client_id', clientId)
    if (tab === 'overdue') q = q.in('status', ['overdue', 'active'])
    if (tab === 'promises') q = q.eq('status', 'defaulted')

    const from = (page - 1) * limit
    const { data, count, error } = await q.range(from, from + limit - 1)
    if (error) throw new Error(error.message)

    const filtered = (data || []).filter((row) => {
      if (!search || !search.trim()) return true
      const s = search.trim().toLowerCase()
      const target = `${row.clients?.first_name || ''} ${row.clients?.last_name || ''} ${row.loan_code || ''} ${row.clients?.client_code || ''}`.toLowerCase()
      return target.includes(s)
    })

    return {
      items: filtered,
      pagination: buildPagination(
        search && search.trim() ? filtered.length : count,
        page,
        limit
      ),
    }
  },

  async createCollectionLog(payload) {
    const { data, error } = await supabase
      .from('collection_logs')
      .insert(payload)
      .select()
      .single()
    if (error) throw new Error(error.message)
    return data
  },

  async getCashMovements({ page = 1, limit = 20, companyId, branchId = null } = {}) {
    let q = supabase
      .from('cash_movements')
      .select('*', { count: 'exact' })
      .order('created_at', { ascending: false })

    if (companyId) q = q.eq('company_id', companyId)
    if (branchId) q = q.eq('branch_id', branchId)

    const from = (page - 1) * limit
    const { data, count, error } = await q.range(from, from + limit - 1)
    if (error) throw new Error(error.message)

    return {
      movements: data || [],
      pagination: buildPagination(count, page, limit),
    }
  },

  async createCashMovement(payload) {
    const { data, error } = await supabase
      .from('cash_movements')
      .insert(payload)
      .select()
      .single()
    if (error) throw new Error(error.message)
    return data
  },
}
