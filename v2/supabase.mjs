// Ortak V2 bağlantısı. Firma kimliği oturumun aktif üyeliklerinden doğrulanır.
const SUPABASE_URL = 'https://rqnpmqvucfiezjcmhmws.supabase.co';
const SUPABASE_KEY = 'sb_publishable_4EHVGE-TEpP5t6k-5Py58g_-dlkcrDD';

export function createV2Client(createClient) {
  return createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { storageKey: 'oz-v2-session', persistSession: true, autoRefreshToken: true }
  });
}

export async function listMemberships(client, application) {
  const roles = application === 'operasyon' ? ['firma_admin', 'operasyon']
    : application === 'mobil' ? ['firma_admin', 'operasyon', 'satici'] : [];
  if (!roles.length) throw new Error('Uygulama tanınmadı.');
  const { data: auth, error: authError } = await client.auth.getUser();
  if (authError || !auth.user) throw new Error('Giriş yapmanız gerekiyor.');
  const { data, error } = await client.from('kullanicilar')
    .select('firma_id,ad,rol,firmalar!inner(id,kod,ad)')
    .eq('user_id', auth.user.id).eq('aktif', true).in('rol', roles);
  if (error) throw error;
  return data;
}

export async function openFirm(client, application, firmCode) {
  const memberships = await listMemberships(client, application);
  const code = String(firmCode ?? '').trim().toLocaleUpperCase('tr-TR');
  const membership = code ? memberships.find(row => row.firmalar.kod === code)
    : memberships.length === 1 ? memberships[0] : null;
  if (!membership) {
    throw new Error(!code && memberships.length > 1 ? 'Devam etmek için firma seçin.' : 'Aktif firma erişiminiz yok.');
  }
  const firmId = membership.firma_id;
  return Object.freeze({
    membership,
    async orders({ tab = 'orders', search = '', page = 0 } = {}) {
      if (!Number.isSafeInteger(page) || page < 0) throw new Error('Sayfa numarası geçersiz.');
      const { data, error } = await client.rpc('oz_panel_orders', {
        p_firma: firmId, p_tab: tab, p_search: String(search).trim(), p_page: page
      });
      if (error) throw error;
      return { rows: data?.rows ?? [], stats: data?.stats ?? {}, total: data?.total ?? 0 };
    },
    async products() {
      const { data, error } = await client.from('urunler')
        .select('id,ad,sku,fiyat,birim').eq('firma_id', firmId).eq('aktif', true).order('ad');
      if (error) throw error;
      return data;
    }
  });
}
