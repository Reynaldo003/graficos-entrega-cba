const API = import.meta.env.VITE_API_URL || 'https://crm.grupoautomotrizryr.com';

function authHeaders() {
  const token = localStorage.getItem('auth.access');
  return token ? { Authorization: `Bearer ${token}` } : {};
}
async function request(path, options = {}) {
  const url = new URL(`${API}${path}`);

  const token = new URLSearchParams(
    window.location.search
  ).get("cc_token");

  if (token) {
    url.searchParams.set("cc_token", token);
  }

  const res = await fetch(url.toString(), {

    ...options,
    headers: {
      ...authHeaders(),
      ...(options.headers || {}),
    },
  });
  if (!res.ok) {
    let message = `HTTP ${res.status}`;
    try {
      const body = await res.json();
      message = body.detail || body.error || message;
    } catch {
      try {
        message = await res.text();
      } catch {
        // ignore
      }
    }
    if (res.status === 404) {
      message = 'HTTP 404: el backend conectado aún no tiene disponible la ruta de Control de Calidad (o la entrega no existe). Hay que desplegar el endpoint y la migración 0015 en el entorno adecuado antes de guardar o descargar PDF.';
    }
    throw new Error(message || 'Error de red.');
  }
  return res;
}

const basePath = (id) => `/citas/api/entregas/${id}/control-calidad/`;

export const controlCalidadApi = {
  get: async (id) => (await request(basePath(id))).json(),
  save: async (id, data) => (await request(basePath(id), {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })).json(),
  pdf: async (id) => {
    const res = await request(`${basePath(id)}pdf/`);
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `control_calidad_entrega_${id}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },
  upload: async (id, archivo) => {
    const form = new FormData();
    form.append('archivo', archivo);
    return (await request(`${basePath(id)}evidencias/`, { method: 'POST', body: form })).json();
  },
  remove: async (id, evidenciaId) => request(`${basePath(id)}evidencias/${evidenciaId}/`, { method: 'DELETE' }),
  download: async (id, evidencia) => {
    const res = await request(`${basePath(id)}evidencias/${evidencia.id}/`);
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = evidencia.nombre || `evidencia_${evidencia.id}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },
};
