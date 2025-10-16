// lib/api.ts
export interface Empleado {
  name: string;
  employee_id?: string;
  id?: string;
  rut: string;
  department: string;
  profile_image_url?: string;
  email?: string;
  phone?: string;
  password?: string;
  face_registered?: boolean;
}

export interface RespuestaApi {
  success: boolean;
  message?: string;
  error?: string;
  employee?: Empleado;
  duplicate_found?: boolean;
  verification?: {
    confidence: string;
  };
}

const URL_BASE_API = import.meta.env.VITE_API_BASE_URL;
const CABECERAS_NGROK = {};

export const servicioApi = {
  // Verificar estado del sistema
  verificarSalud: async (): Promise<boolean> => {
    try {
      const respuesta = await fetch(`${URL_BASE_API}/api/health/`);
      return respuesta.ok;
    } catch {
      return false;
    }
  },

  // Verificar rostro
  verificarRostro: async (foto: string, tipo: 'entrada' | 'salida'): Promise<RespuestaApi> => {
    try {
      const respuesta = await fetch(`${URL_BASE_API}/api/verify-face/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...CABECERAS_NGROK,
        },
        body: JSON.stringify({
          photo: foto,
          type: tipo,
          latitude: null,
          longitude: null,
          address: 'Tótem de Asistencia'
        })
      });

      if (!respuesta.ok) {
        const errorData = await respuesta.json().catch(() => ({}));
        return {
          success: false,
          error: errorData.error || 'Error al verificar el rostro'
        };
      }

      return await respuesta.json();
    } catch (error) {
      console.error('Error en verificarRostro:', error);
      return {
        success: false,
        error: 'Error de conexión al verificar el rostro'
      };
    }
  },

  // Marcar asistencia manual
  marcarAsistencia: async (idEmpleado: string, tipo: 'entrada' | 'salida'): Promise<RespuestaApi> => {
    try {
      const respuesta = await fetch(`${URL_BASE_API}/api/mark-attendance/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...CABECERAS_NGROK,
        },
        body: JSON.stringify({
          employee_id: idEmpleado,
          type: tipo,
          latitude: null,
          longitude: null,
          address: 'Tótem de Asistencia - Ingreso Manual'
        })
      });

      if (!respuesta.ok) {
        const errorData = await respuesta.json().catch(() => ({}));
        return {
          success: false,
          error: errorData.error || 'Error al marcar asistencia'
        };
      }

      return await respuesta.json();
    } catch (error) {
      console.error('Error en marcarAsistencia:', error);
      return {
        success: false,
        error: 'Error de conexión al marcar asistencia'
      };
    }
  },

  // Validar credenciales de acceso
  validarCredenciales: async (rut: string, password: string, tipo: 'entrada' | 'salida' = 'entrada'): Promise<RespuestaApi> => {
    try {
      const respuesta = await fetch(`${URL_BASE_API}/api/manual-auth/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...CABECERAS_NGROK,
        },
        body: JSON.stringify({
          rut: rut,
          password: password,
          attendance_type: tipo
        })
      });

      // Si la respuesta no es exitosa, intentamos obtener el mensaje de error
      if (!respuesta.ok) {
        const errorData = await respuesta.json().catch(() => ({}));
        return {
          success: false,
          error: errorData.error || `Error en la autenticación (${respuesta.status})`
        };
      }

      const datos = await respuesta.json();
      
      // Verificamos si la respuesta tiene los datos esperados
      if (!datos.employee) {
        return {
          success: false,
          error: 'Datos de empleado no recibidos correctamente'
        };
      }

      return {
        success: true,
        employee: datos.employee,
        message: datos.message || 'Autenticación exitosa'
      };
    } catch (error) {
      console.error('Error al validar credenciales:', error);
      return {
        success: false,
        error: 'Error de conexión con el servidor. Verifica que el servidor esté en ejecución.'
      };
    }
  }
};