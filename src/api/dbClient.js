import { supabase, isSupabaseConfigured } from "@/lib/supabaseClient";

// E-mails com acesso ao Painel do Operador. Mantenha em sincronia com
// as políticas de segurança em supabase-schema.sql.
const ADMIN_EMAILS = [
  "grbiosport@gmail.com",
  "raphaelzalfa@gmail.com",
  "miragusgmmvipej@gmail.com",
];

function mapSupabaseUser(sbUser) {
  if (!sbUser) return null;
  const email = (sbUser.email || "").toLowerCase();
  const role =
    sbUser.app_metadata?.role ||
    (ADMIN_EMAILS.includes(email) ? "admin" : "user");

  return {
    id: sbUser.id,
    email: sbUser.email,
    role,
    user_metadata: sbUser.user_metadata || {},
    app_metadata: sbUser.app_metadata || {},
  };
}

const auth = {
  isConfigured: () => isSupabaseConfigured,

  loginViaEmailPassword: async (email, password) => {
    if (!supabase) {
      throw new Error(
        "Supabase não configurado. Defina VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY."
      );
    }
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) {
      throw new Error(error.message || "Email ou senha inválidos");
    }
    return {
      user: mapSupabaseUser(data.user),
      session: data.session,
    };
  },

  me: async () => {
    if (!supabase) return null;
    const { data, error } = await supabase.auth.getUser();
    if (error || !data?.user) return null;
    return mapSupabaseUser(data.user);
  },

  isAuthenticated: async () => {
    if (!supabase) return false;
    const { data, error } = await supabase.auth.getSession();
    if (error) return false;
    return Boolean(data?.session?.user);
  },

  logout: async (redirectTo) => {
    if (supabase) {
      await supabase.auth.signOut();
    }
    if (redirectTo) {
      window.location.href = redirectTo;
    }
  },

  resetPasswordRequest: async (email) => {
    if (!supabase) {
      throw new Error("Supabase não configurado.");
    }
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (error) throw new Error(error.message);
  },

  resetPassword: async ({ newPassword }) => {
    if (!supabase) {
      throw new Error("Supabase não configurado.");
    }
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw new Error(error.message);
  },
};

// Camada de dados sobre o Supabase, com a mesma interface que as telas
// filter/create/update/delete/count.
function makeEntity(table, { dateField = "created_date", returnRow = true } = {}) {
  const ensure = () => {
    if (!supabase) {
      throw new Error(
        "Supabase não configurado. Defina VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY."
      );
    }
  };

  const mapRow = (row) =>
    row ? { ...row, created_date: row.created_date || row.created_at } : row;

  return {
    filter: async (query = {}, options = {}) => {
      ensure();
      const fields = options.fields?.length ? options.fields.join(",") : "*";
      let req = supabase.from(table).select(fields);

      for (const [key, value] of Object.entries(query || {})) {
        if (key === "$or" && Array.isArray(value)) {
          const parts = [];
          for (const cond of value) {
            for (const [col, condValue] of Object.entries(cond)) {
              const term = condValue?.$regex ?? condValue;
              if (term) parts.push(`${col}.ilike.%${String(term).replace(/[%_,()]/g, " ")}%`);
            }
          }
          if (parts.length) req = req.or(parts.join(","));
        } else if (value !== undefined && value !== null) {
          req = req.eq(key, value);
        }
      }

      const sort = options.sort || `-${dateField}`;
      const descending = sort.startsWith("-");
      const sortCol = descending ? sort.slice(1) : sort;
      req = req.order(sortCol, { ascending: !descending, nullsFirst: false });

      if (options.limit) req = req.limit(options.limit);

      const { data, error } = await req;
      if (error) throw new Error(error.message);
      return { items: (data || []).map(mapRow), has_more: false, next_cursor: null };
    },

    get: async (id) => {
      ensure();
      const { data, error } = await supabase
        .from(table)
        .select("*")
        .eq("id", id)
        .maybeSingle();
      if (error) throw new Error(error.message);
      return mapRow(data);
    },

    create: async (payload) => {
      ensure();
      // Leads: visitante anônimo pode inserir, mas não ler de volta (RLS).
      // Pedir a linha de retorno faria o insert inteiro falhar.
      if (!returnRow) {
        const { error } = await supabase.from(table).insert(payload);
        if (error) throw new Error(error.message);
        return payload;
      }
      const { data, error } = await supabase
        .from(table)
        .insert(payload)
        .select()
        .single();
      if (error) throw new Error(error.message);
      return mapRow(data);
    },

    update: async (id, payload) => {
      ensure();
      const { data, error } = await supabase
        .from(table)
        .update(payload)
        .eq("id", id)
        .select()
        .single();
      if (error) throw new Error(error.message);
      return mapRow(data);
    },

    delete: async (id) => {
      ensure();
      const { error } = await supabase.from(table).delete().eq("id", id);
      if (error) throw new Error(error.message);
      return {};
    },

    count: async () => {
      ensure();
      const { count, error } = await supabase
        .from(table)
        .select("*", { count: "exact", head: true });
      if (error) throw new Error(error.message);
      return count || 0;
    },
  };
}

export const db = {
  auth,
  entities: {
    Academias: makeEntity("academias", { dateField: "ultima_higienizacao" }),
    Lead: makeEntity("leads", { returnRow: false }),
    Diagnosticos: makeEntity("diagnosticos"),
    Prospectos: makeEntity("prospectos"),
    ParametrosPreco: makeEntity("parametros_preco", { dateField: "id" }),
  },
  integrations: {
    Core: {
      UploadFile: async () => ({ file_url: "" }),
    },
  },
};

export default db;
