// ============ CONFIGURACIÓN API ============
const API_URL = 'http://localhost:3000/api';

const api = {
  async request(endpoint, options = {}) {
    const token = localStorage.getItem('token');
    
    const headers = {
      'Content-Type': 'application/json',
      ...options.headers
    };
    
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    
    try {
      const response = await fetch(`${API_URL}${endpoint}`, {
        ...options,
        headers
      });
      
      const data = await response.json();
      
      if (!response.ok) {
        throw new Error(data.error || 'Error en la petición');
      }
      
      return data;
    } catch (error) {
      console.error('API Error:', error);
      throw error;
    }
  },
  
  auth: {
    login: (credentials) => api.request('/auth/login', {
      method: 'POST',
      body: JSON.stringify(credentials)
    }),
    register: (userData) => api.request('/auth/register', {
      method: 'POST',
      body: JSON.stringify(userData)
    }),
    getProfile: () => api.request('/auth/profile'),
    updateProfile: (data) => api.request('/auth/profile', {
      method: 'PUT',
      body: JSON.stringify(data)
    }),
    recoverPassword: (email) => api.request('/auth/recover-password', {
      method: 'POST',
      body: JSON.stringify({ email })
    })
  },
  
  citas: {
    getAll: () => api.request('/citas'),
    getHistorial: () => api.request('/citas/historial'),
    create: (cita) => api.request('/citas', {
      method: 'POST',
      body: JSON.stringify(cita)
    }),
    cancel: (id) => api.request(`/citas/${id}/cancel`, {
      method: 'PUT'
    }),
    getDoctores: () => api.request('/citas/doctores'),
    getEspecialidades: () => api.request('/citas/especialidades')
  },
  
  expedientes: {
    getAll: () => api.request('/expedientes'),
    getPrescripciones: () => api.request('/expedientes/prescripciones')
  },
  
  pagos: {
    getAll: () => api.request('/pagos'),
    create: (pago) => api.request('/pagos', {
      method: 'POST',
      body: JSON.stringify(pago)
    })
  }
};

// ============ COMPOSABLES ============

function useToast() {
  const toastMsg = Vue.ref('');
  let toastTimer = null;
  
  const showToast = (msg, duration = 3000) => {
    toastMsg.value = msg;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastMsg.value = '', duration);
  };
  
  return { toastMsg, showToast };
}

function useAuth(showToast) {
  const currentUser = Vue.ref(null);
  const isLoading = Vue.ref(false);
  
  const loginForm = Vue.reactive({ email: '', contrasena: '' });
  const regForm = Vue.reactive({
    nombre: '',
    apellidos: '',
    contrasena: '',
    email: '',
    telefono: '',
    direccion: '',
    fecha_nacimiento: '',
    curp: '',
    genero: '',
    contacto_emergencia_nombre: '',
    contacto_emergencia_telefono: ''
  });
  const recuperarEmail = Vue.ref('');
  const editForm = Vue.reactive({
  nombre_completo: '',
  email: '',
  telefono: '',
  direccion: '',
  contacto_emergencia_nombre: '',
  contacto_emergencia_telefono: ''
});
  
  const generoLabel = Vue.computed(() => {
    if (!currentUser.value) return '';
    const map = { 'masculino': 'Masculino', 'femenino': 'Femenino' };
    return map[currentUser.value.genero] || 'No registrado';
  });
  
  const loadProfile = async () => {
    const token = localStorage.getItem('token');
    if (!token) return false;
    
    try {
      isLoading.value = true;
      const data = await api.auth.getProfile();
      currentUser.value = data;
      return true;
    } catch (error) {
      console.error('Error cargando perfil:', error);
      localStorage.removeItem('token');
      return false;
    } finally {
      isLoading.value = false;
    }
  };
  
  const doLogin = async () => {
    if (!loginForm.email || !loginForm.contrasena) {
      showToast('Completa todos los campos');
      return false;
    }
    
    try {
      isLoading.value = true;
      const data = await api.auth.login(loginForm);
      localStorage.setItem('token', data.token);
      currentUser.value = data.user;
      showToast('¡Bienvenido!');
      return true;
    } catch (error) {
      showToast(error.message || 'Error al iniciar sesión');
      return false;
    } finally {
      isLoading.value = false;
    }
  };
  
  const doRecuperar = async () => {
    if (!recuperarEmail.value) {
      showToast('Ingresa tu correo');
      return false;
    }
    
    try {
      await api.auth.recoverPassword(recuperarEmail.value);
      showToast('Enlace enviado a ' + recuperarEmail.value);
      return true;
    } catch (error) {
      showToast(error.message || 'Error al enviar el enlace');
      return false;
    }
  };
  
  const initEditForm = () => {
  if (currentUser.value) {
    Object.assign(editForm, {
      nombre_completo: currentUser.value.nombre_completo || '',
      email: currentUser.value.email || '',
      telefono: currentUser.value.telefono || '',
      direccion: currentUser.value.direccion || '',
      contacto_emergencia_nombre: currentUser.value.contacto_emergencia_nombre || '',
      contacto_emergencia_telefono: currentUser.value.contacto_emergencia_telefono || ''
    });
  }
};
  
  const guardarPerfil = async () => {
    try {
      const data = await api.auth.updateProfile(editForm);
      currentUser.value = data.user;
      showToast('Perfil actualizado');
      return true;
    } catch (error) {
      showToast(error.message || 'Error al actualizar perfil');
      return false;
    }
  };
  
  const logout = () => {
    localStorage.removeItem('token');
    currentUser.value = null;
    showToast('Sesión cerrada');
  };
  
  return {
    currentUser, isLoading, loginForm, regForm, recuperarEmail, editForm, generoLabel,
    loadProfile, doLogin, doRecuperar, initEditForm, guardarPerfil, logout
  };
}

function useCitas(showToast) {
  const citas = Vue.ref([]);
  const historialCitas = Vue.ref([]);
  const doctores = Vue.ref([]);
  const especialidades = Vue.ref([]);
  const searchCita = Vue.ref('');
  const searchHistorial = Vue.ref('');
  const modalCancelar = Vue.ref(false);
  const citaSeleccionada = Vue.ref(null);
  
  const nuevaCita = Vue.reactive({ 
    id_medico: 1, 
    fecha_cita: '', 
    motivo_consulta: '',
    tipo_cita: 'primera_vez',
    duracion_minutos: 30,
    hora: '',
    fecha: ''
  });
  
  const hoy = new Date().toISOString().split('T')[0];
  const horasBase = ['08:00','08:30','09:00','09:30','10:00','10:30','11:00','11:30','12:00','12:30','14:00','14:30','15:00','15:30','16:00','16:30','17:00'];
  const horasOcupadas = Vue.ref([]);
  const errorHora = Vue.ref('');
  
  const horasDisponibles = Vue.computed(() => {
    const ahora = new Date();
    const hoyStr = ahora.toISOString().split('T')[0];
    
    if (nuevaCita.fecha === hoyStr) {
      const horaActual = ahora.getHours();
      const minutosActual = ahora.getMinutes();
      // Requiere al menos 1 hora de anticipación
      const minutosActualTotal = horaActual * 60 + minutosActual;
      
      return horasBase.filter(hora => {
        const [h, m] = hora.split(':').map(Number);
        const minutosHora = h * 60 + m;
        return minutosHora >= minutosActualTotal + 60;
      });
    }
    
    return horasBase;
  });
  
  const horasDisponiblesFiltradas = Vue.computed(() => {
    return horasDisponibles.value.filter(h => !horasOcupadas.value.includes(h));
  });
  
  const cargarHorasOcupadas = async (fecha) => {
    if (!fecha) return;
    try {
      const token = localStorage.getItem('token');
      const idMedico = nuevaCita.id_medico || 1;
      const res = await fetch(`${API_URL}/citas/horas-ocupadas?fecha=${fecha}&id_medico=${idMedico}`, {
        headers: { 'Authorization': 'Bearer ' + token }
      });
      if (res.ok) {
        const data = await res.json();
        horasOcupadas.value = data.horas || [];
      } else {
        // Fallback: usar las citas locales del usuario
        const citasDelDia = citas.value.filter(c => c.fecha === fecha);
        horasOcupadas.value = citasDelDia.map(c => c.hora);
      }
    } catch (error) {
      console.error('Error cargando horas ocupadas:', error);
      horasOcupadas.value = [];
    }
  };
  
  const verificarHoraSeleccionada = () => {
    if (horasOcupadas.value.includes(nuevaCita.hora)) {
      errorHora.value = 'Este horario ya está ocupado';
      nuevaCita.hora = '';
    } else {
      errorHora.value = '';
    }
  };
  
  const citasFiltradas = Vue.computed(() => {
    if (!searchCita.value) return citas.value;
    const q = searchCita.value.toLowerCase();
    return citas.value.filter(c => c.medico?.toLowerCase().includes(q) || c.especialidad?.toLowerCase().includes(q));
  });
  
  const historialFiltrado = Vue.computed(() => {
    if (!searchHistorial.value) return historialCitas.value;
    const q = searchHistorial.value.toLowerCase();
    return historialCitas.value.filter(c => c.medico?.toLowerCase().includes(q) || c.fecha?.includes(q));
  });
  
  const loadCitas = async () => {
    try {
      citas.value = await api.citas.getAll();
    } catch (error) {
      console.error('Error cargando citas:', error);
    }
  };
  
  const loadHistorial = async () => {
    try {
      historialCitas.value = await api.citas.getHistorial();
    } catch (error) {
      console.error('Error cargando historial:', error);
    }
  };
  
  const loadDoctores = async () => {
    try {
      doctores.value = await api.citas.getDoctores();
    } catch (error) {
      console.error('Error cargando doctores:', error);
    }
  };
  
  const loadEspecialidades = async () => {
    try {
      especialidades.value = await api.citas.getEspecialidades();
    } catch (error) {
      console.error('Error cargando especialidades:', error);
    }
  };
  
  const abrirModalCancelar = (cita) => {
    citaSeleccionada.value = cita;
    modalCancelar.value = true;
  };
  
  const confirmarCancelar = async () => {
    try {
      await api.citas.cancel(citaSeleccionada.value.id);
      showToast('Cita cancelada');
      modalCancelar.value = false;
      await loadCitas();
    } catch (error) {
      showToast(error.message || 'Error al cancelar cita');
    }
  };
  
  const getMensajeCancelar = Vue.computed(() => {
    if (!citaSeleccionada.value) return '';
    return `¿Cancelar cita con ${citaSeleccionada.value.medico}?`;
  });
  
  return {
    citas, historialCitas, doctores, especialidades, searchCita, searchHistorial,
    citasFiltradas, historialFiltrado, nuevaCita, hoy,
    horasDisponibles, horasDisponiblesFiltradas, horasOcupadas, errorHora,
    modalCancelar, citaSeleccionada, getMensajeCancelar,
    loadCitas, loadHistorial, loadDoctores, loadEspecialidades,
    abrirModalCancelar, confirmarCancelar,
    cargarHorasOcupadas, verificarHoraSeleccionada
  };
}

function useExpedientes() {
  const expedientes = Vue.ref([]);
  const recetas = Vue.ref([]);
  const recetaSeleccionada = Vue.ref(null);

  const loadRecetas = async () => {
    try {
      const token = localStorage.getItem('token');
      const res = await fetch('http://localhost:3000/api/recetas/mis-recetas', {
        headers: { 'Authorization': 'Bearer ' + token }
      });
      if (res.ok) recetas.value = await res.json();
    } catch(e) { console.error('Error cargando recetas:', e); }
  };
  const searchExpediente = Vue.ref('');
  
  const expedientesFiltrados = Vue.computed(() => {
    if (!searchExpediente.value) return expedientes.value;
    const q = searchExpediente.value.toLowerCase();
    return expedientes.value.filter(e => e.medico?.toLowerCase().includes(q));
  });
  
  const loadExpedientes = async () => {
    try {
      expedientes.value = await api.expedientes.getAll();
    } catch (error) {
      console.error('Error cargando expedientes:', error);
    }
  };
  
  return { expedientes, searchExpediente, expedientesFiltrados, loadExpedientes, recetas, recetaSeleccionada, loadRecetas };
}

function usePagos(showToast) {
  const pagos = Vue.ref([]);
  
  const loadPagos = async () => {
    try {
      pagos.value = await api.pagos.getAll();
    } catch (error) {
      console.error('Error cargando pagos:', error);
    }
  };
  
  return { pagos, loadPagos };
}

// ============ COMPONENTES ============

const AppHeader = {
  props: ['title', 'showBack', 'showHamburger', 'showIcon'],
  emits: ['back', 'hamburger', 'icon'],
  template: `
    <div class="app-header">
      <button v-if="showHamburger" class="hamburger-btn" @click="$emit('hamburger')">
        <span></span><span></span><span></span>
      </button>
      <button v-else-if="showBack" class="header-back" @click="$emit('back')">←</button>
      <div v-else style="width:36px"></div>
      <span class="header-title">{{ title }}</span>
      <div v-if="showIcon" class="header-icon" @click="$emit('icon')">👤</div>
      <div v-else style="width:36px"></div>
    </div>
  `
};

const BottomNav = {
  props: ['active'],
  emits: ['navigate'],
  template: `
    <div class="bottom-nav">
      <div class="bottom-nav-item" :class="{ active: active === 'home' }" @click="$emit('navigate', 'home')">
        <span>🏠</span><span class="nav-label">Home</span>
      </div>
      <div class="bottom-nav-item" :class="{ active: active === 'citas' }" @click="$emit('navigate', 'citas')">
        <span>📅</span><span class="nav-label">Citas</span>
      </div>
      <div class="bottom-nav-item" :class="{ active: active === 'notificaciones' }" @click="$emit('navigate', 'notificaciones')">
        <span>🔔</span><span class="nav-label">Avisos</span>
      </div>
      <div class="bottom-nav-item" :class="{ active: active === 'perfil' }" @click="$emit('navigate', 'perfil')">
        <span>👤</span><span class="nav-label">Perfil</span>
      </div>
    </div>
  `
};

const SearchBar = {
  props: ['modelValue', 'placeholder'],
  emits: ['update:modelValue'],
  template: `
    <div class="search-bar">
      <span>🔍</span>
      <input :value="modelValue" @input="$emit('update:modelValue', $event.target.value)" :placeholder="placeholder || 'Buscar...'" />
    </div>
  `
};

const ModalConfirm = {
  props: ['show', 'title', 'message'],
  emits: ['close', 'confirm'],
  template: `
    <div v-if="show" class="modal-overlay" @click.self="$emit('close')">
      <div class="modal-box">
        <div class="modal-title">{{ title }}</div>
        <p style="font-size:14px;color:#555;text-align:center;line-height:1.5">{{ message }}</p>
        <div class="modal-actions">
          <button class="btn-modal-cancel" @click="$emit('close')">Cancelar</button>
          <button class="btn-modal-confirm" @click="$emit('confirm')">Confirmar</button>
        </div>
      </div>
    </div>
  `
};

const Toast = {
  props: ['message'],
  template: `<div v-if="message" class="toast">{{ message }}</div>`
};

// ============ APP PRINCIPAL ============

const App = {
  components: { AppHeader, BottomNav, SearchBar, ModalConfirm, Toast },
  
  setup() {
    const currentView = Vue.ref('login');
    const sidebarOpen = Vue.ref(false);
    
    const { toastMsg, showToast } = useToast();
    const auth = useAuth(showToast);
    const citasHook = useCitas(showToast);
    const expedientesHook = useExpedientes();
    const pagosHook = usePagos(showToast);
    
    const fechaActual = Vue.ref(new Date());
    const diaSeleccionado = Vue.ref(null);
    const citaCreadaId = Vue.ref(null);
    
    const motivoCancelacion = Vue.ref('');
    const citaSeleccionadaParaCancelar = Vue.ref(null);
    const citaSeleccionadaHistorial = Vue.ref(null);
    
    const errorLogin = Vue.ref('');
    
    const erroresRegistro = Vue.reactive({
      nombre: '', apellidos: '', contrasena: '', email: '', telefono: ''
    });
    
    const guardarDatosContacto = async () => {
  // Validaciones básicas
  if (!auth.editForm.telefono || !auth.editForm.email || !auth.editForm.direccion) {
    showToast('Completa los campos requeridos');
    return;
  }
  
  // Validar teléfono (10 dígitos)
  const telefonoLimpio = auth.editForm.telefono.replace(/\D/g, '');
  if (telefonoLimpio.length !== 10) {
    showToast('El teléfono debe tener 10 dígitos');
    return;
  }
  
  // Validar email
  if (!validarEmail(auth.editForm.email)) {
    showToast('Ingresa un email válido');
    return;
  }
  
  try {
    const data = await api.auth.updateProfile({
      nombre_completo: auth.editForm.nombre_completo,
      email: auth.editForm.email,
      telefono: auth.editForm.telefono,
      direccion: auth.editForm.direccion,
      contacto_emergencia_nombre: auth.editForm.contacto_emergencia_nombre,
      contacto_emergencia_telefono: auth.editForm.contacto_emergencia_telefono
    });
    
    auth.currentUser.value = data.user;
    showToast('Datos actualizados correctamente');
    navigate('perfil');
  } catch (error) {
    showToast(error.message || 'Error al actualizar los datos');
  }
};

    const erroresRegistro2 = Vue.reactive({
      direccion: '', fecha_nacimiento: '', curp: '', genero: ''
    });
    
    const pagoConsultorioForm = Vue.reactive({ monto: '500.00', email: '' });
    const pagoEnLineaForm = Vue.reactive({ monto: '500.00', metodo_pago: '', referencia: '', email: '' });
    
    const ticketInfo = Vue.reactive({ folio: '', fecha: '', monto: '', email: '' });
    const ticketEnLineaInfo = Vue.reactive({ folio: '', fecha: '', monto: '', metodo_pago: '', referencia: '', email: '' });
    
    const nombreMes = Vue.computed(() => fechaActual.value.toLocaleDateString('es-MX', { month: 'long' }).toUpperCase());
    const añoActual = Vue.computed(() => fechaActual.value.getFullYear());
    
    const diasCalendario = Vue.computed(() => {
      const año = fechaActual.value.getFullYear();
      const mes = fechaActual.value.getMonth();
      const primerDia = new Date(año, mes, 1);
      const ultimoDia = new Date(año, mes + 1, 0);
      let diaInicio = primerDia.getDay();
      const dias = [];
      
      for (let i = 0; i < diaInicio; i++) {
        dias.push({ numero: '', tipo: 'vacio', fecha: null });
      }
      
      const hoy = new Date();
      hoy.setHours(0, 0, 0, 0);
      
      for (let i = 1; i <= ultimoDia.getDate(); i++) {
        const fecha = new Date(año, mes, i);
        const fechaStr = fecha.toISOString().split('T')[0];
        let tipo = 'disponible';
        if (fecha < hoy) tipo = 'no-disponible';
        else if (fecha.getDay() === 0) tipo = 'no-laborable';
        dias.push({ numero: i, tipo, fecha: fechaStr });
      }
      return dias;
    });
    
    const seleccionarDia = (dia) => {
      if (dia.tipo === 'disponible') {
        diaSeleccionado.value = dia.fecha;
        citasHook.nuevaCita.fecha = dia.fecha;
        citasHook.cargarHorasOcupadas(dia.fecha);
      }
    };
    
    const mesAnterior = () => {
      const nuevoMes = new Date(fechaActual.value);
      nuevoMes.setMonth(nuevoMes.getMonth() - 1);
      fechaActual.value = nuevoMes;
    };
    
    const mesSiguiente = () => {
      const nuevoMes = new Date(fechaActual.value);
      nuevoMes.setMonth(nuevoMes.getMonth() + 1);
      fechaActual.value = nuevoMes;
    };
    
    const validarEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
    const validarTelefono = (tel) => /^\d{10}$/.test(tel.replace(/\D/g, ''));
    const validarCURP = (curp) => curp.length === 18;
    
    const limpiarErroresRegistro = () => {
      erroresRegistro.nombre = '';
      erroresRegistro.apellidos = '';
      erroresRegistro.contrasena = '';
      erroresRegistro.email = '';
      erroresRegistro.telefono = '';
    };
    
    const limpiarErroresRegistro2 = () => {
      erroresRegistro2.direccion = '';
      erroresRegistro2.fecha_nacimiento = '';
      erroresRegistro2.curp = '';
      erroresRegistro2.genero = '';
    };
    
    const validarPaso1 = () => {
      limpiarErroresRegistro();
      let esValido = true;
      if (!auth.regForm.nombre?.trim()) { erroresRegistro.nombre = 'El nombre es requerido'; esValido = false; }
      if (!auth.regForm.apellidos?.trim()) { erroresRegistro.apellidos = 'Los apellidos son requeridos'; esValido = false; }
      if (!auth.regForm.contrasena) { erroresRegistro.contrasena = 'La contraseña es requerida'; esValido = false; }
      else if (auth.regForm.contrasena.length < 6) { erroresRegistro.contrasena = 'Mínimo 6 caracteres'; esValido = false; }
      if (!auth.regForm.email) { erroresRegistro.email = 'El email es requerido'; esValido = false; }
      else if (!validarEmail(auth.regForm.email)) { erroresRegistro.email = 'Email inválido'; esValido = false; }
      if (!auth.regForm.telefono) { erroresRegistro.telefono = 'El teléfono es requerido'; esValido = false; }
      else if (!validarTelefono(auth.regForm.telefono)) { erroresRegistro.telefono = '10 dígitos'; esValido = false; }
      return esValido;
    };
    
    const validarPaso2 = () => {
      limpiarErroresRegistro2();
      let esValido = true;
      if (!auth.regForm.direccion?.trim()) { erroresRegistro2.direccion = 'La dirección es requerida'; esValido = false; }
      if (!auth.regForm.fecha_nacimiento) { erroresRegistro2.fecha_nacimiento = 'Fecha requerida'; esValido = false; }
      if (!auth.regForm.curp) { erroresRegistro2.curp = 'CURP requerido'; esValido = false; }
      else if (!validarCURP(auth.regForm.curp)) { erroresRegistro2.curp = '18 caracteres'; esValido = false; }
      if (!auth.regForm.genero) { erroresRegistro2.genero = 'Selecciona tu género'; esValido = false; }
      return esValido;
    };
    
    const validarYAvanzar = () => {
      if (validarPaso1()) {
        localStorage.setItem('regPaso1', JSON.stringify({
          nombre: auth.regForm.nombre,
          apellidos: auth.regForm.apellidos,
          contrasena: auth.regForm.contrasena,
          email: auth.regForm.email,
          telefono: auth.regForm.telefono
        }));
        navigate('seleccionRol');
      }
    };
    
    const validarYRegistrar = async () => {
      if (!validarPaso2()) return;
      
      const paso1 = JSON.parse(localStorage.getItem('regPaso1') || '{}');
      const datosCompletos = {
        nombre: paso1.nombre,
        apellidos: paso1.apellidos,
        nombre_completo: `${paso1.nombre} ${paso1.apellidos}`,
        contrasena: paso1.contrasena,
        email: paso1.email,
        telefono: paso1.telefono,
        direccion: auth.regForm.direccion,
        fecha_nacimiento: auth.regForm.fecha_nacimiento,
        curp: auth.regForm.curp,
        genero: auth.regForm.genero,
        contacto_emergencia_nombre: auth.regForm.contacto_emergencia_nombre,
        contacto_emergencia_telefono: auth.regForm.contacto_emergencia_telefono
      };
      
      try {
        const data = await api.auth.register(datosCompletos);
        localStorage.setItem('token', data.token);
        auth.currentUser.value = data.user;
        localStorage.removeItem('regPaso1');
        showToast('¡Registro exitoso! Bienvenido');
        navigate('home');
      } catch (error) {
        showToast(error.message || 'Error al registrar');
      }
    };
    
    auth.loadProfile().then(isLogged => { if (isLogged) currentView.value = 'home'; });
    
   const navigate = async (view) => {
  currentView.value = view;
  window.scrollTo(0, 0);
  
  if (view === 'citas' || view === 'cancelarCita') await citasHook.loadCitas();
  if (view === 'historialCitas') await citasHook.loadHistorial();
  if (view === 'agendarCita') {
    fechaActual.value = new Date();
    diaSeleccionado.value = null;
    await citasHook.loadCitas();
  }
   if (view === 'expedientes') {
    currentView.value = 'prescripcionesActivas';
    window.scrollTo(0, 0);
    await expedientesHook.loadRecetas();
    return;
  }
  if (view === 'pagos' || view === 'historialPagos') await pagosHook.loadPagos();
  if (view === 'perfil') await auth.loadProfile();
};
    
    const handleLogin = async () => {
      errorLogin.value = '';
      if (!auth.loginForm.email) { errorLogin.value = 'Ingresa tu correo'; return; }
      if (!validarEmail(auth.loginForm.email)) { errorLogin.value = 'Email inválido'; return; }
      if (!auth.loginForm.contrasena) { errorLogin.value = 'Ingresa tu contraseña'; return; }
      
      auth.isLoading.value = true;
      try {
        const data = await api.auth.login({ email: auth.loginForm.email, contrasena: auth.loginForm.contrasena });
        localStorage.setItem('token', data.token);
        auth.currentUser.value = data.user;
        showToast('¡Bienvenido!');
        if (data.user.tipo === 'medico') {
          window.location.href = '/js/index-medico.html';
        } else {
          navigate('home');
        }
      } catch (error) {
        errorLogin.value = 'Correo o contraseña incorrectos';
      } finally {
        auth.isLoading.value = false;
      }
    };
    
    const handleRecuperar = async () => {
      if (!auth.recuperarEmail) { showToast('Ingresa tu correo'); return; }
      await auth.doRecuperar();
      navigate('login');
    };
    
    const handleLogout = () => { auth.logout(); navigate('login'); };
    
    const handleGuardarPerfil = async () => {
      const success = await auth.guardarPerfil();
      if (success) navigate('perfil');
    };
    
    const irAPago = () => {
      if (!diaSeleccionado.value) { showToast('Selecciona una fecha'); return; }
      if (!citasHook.nuevaCita.hora) { showToast('Selecciona una hora'); return; }
      if (!citasHook.nuevaCita.motivo_consulta) { showToast('Describe el motivo'); return; }
      if (citasHook.horasOcupadas.value.includes(citasHook.nuevaCita.hora)) { showToast('Horario no disponible'); return; }
      
      citasHook.nuevaCita.fecha_cita = `${diaSeleccionado.value}T${citasHook.nuevaCita.hora}:00`;
      citasHook.nuevaCita.id_medico = 1;
      navigate('metodoPago');
    };
    
    const irAFormularioPago = () => {
      if (auth.currentUser.value) pagoConsultorioForm.email = auth.currentUser.value.email || '';
      navigate('formularioPagoConsultorio');
    };
    
    const confirmarFormularioPago = async () => {
      if (!pagoConsultorioForm.monto || !pagoConsultorioForm.email) { showToast('Completa todos los campos'); return; }
      try {
        const result = await api.citas.create(citasHook.nuevaCita);
        citaCreadaId.value = result.cita.id;
        ticketInfo.folio = result.cita.id ? String(result.cita.id).padStart(6,'0') : `CITA-${Date.now().toString().slice(-8)}`;
        ticketInfo.fecha = new Date().toLocaleDateString('es-MX');
        ticketInfo.monto = pagoConsultorioForm.monto;
        ticketInfo.email = pagoConsultorioForm.email;
        showToast('¡Cita agendada!');
        Object.assign(citasHook.nuevaCita, { id_medico: 1, fecha_cita: '', motivo_consulta: '', hora: '', fecha: '' });
        diaSeleccionado.value = null;
        await citasHook.loadCitas();
        navigate('confirmacionPagoConsultorio');
      } catch (error) {
        showToast(error.message || 'Error al agendar');
      }
    };
    
    const irATicket = () => navigate('ticketPago');
    const imprimirTicket = () => window.print();
    const irAHomeDesdeTicket = () => { Object.assign(pagoConsultorioForm, { monto: '500.00', email: '' }); navigate('home'); };
    
    const irAFormularioPagoEnLinea = () => {
      if (auth.currentUser.value) pagoEnLineaForm.email = auth.currentUser.value.email || '';
      navigate('formularioPagoEnLinea');
    };
    
    const confirmarPagoEnLinea = async () => {
      if (!pagoEnLineaForm.monto || !pagoEnLineaForm.metodo_pago || !pagoEnLineaForm.email) { showToast('Completa los campos'); return; }
      try {
        const result = await api.citas.create(citasHook.nuevaCita);
        ticketEnLineaInfo.folio = result.cita.id ? String(result.cita.id).padStart(6,'0') : 'PAGO-' + Date.now().toString().slice(-8);
        ticketEnLineaInfo.fecha = new Date().toLocaleDateString('es-MX');
        ticketEnLineaInfo.monto = pagoEnLineaForm.monto;
        ticketEnLineaInfo.metodo_pago = pagoEnLineaForm.metodo_pago;
        ticketEnLineaInfo.referencia = pagoEnLineaForm.referencia || ticketEnLineaInfo.folio;
        ticketEnLineaInfo.email = pagoEnLineaForm.email;
        
        await api.pagos.create({ id_cita: result.cita.id, monto: parseFloat(pagoEnLineaForm.monto), metodo_pago: pagoEnLineaForm.metodo_pago, referencia: ticketEnLineaInfo.referencia });
        showToast('¡Pago exitoso!');
        Object.assign(citasHook.nuevaCita, { id_medico: 1, fecha_cita: '', motivo_consulta: '', hora: '', fecha: '' });
        diaSeleccionado.value = null;
        await citasHook.loadCitas();
        navigate('confirmacionPagoEnLinea');
      } catch (error) {
        showToast(error.message || 'Error al procesar pago');
      }
    };
    
    const irATicketEnLinea = () => navigate('ticketPagoEnLinea');
    const imprimirTicketEnLinea = () => window.print();
    const irAHomeDesdeTicketEnLinea = () => { Object.assign(pagoEnLineaForm, { monto: '500.00', metodo_pago: '', referencia: '', email: '' }); navigate('home'); };
    
    const seleccionarRol = (rol) => {
      localStorage.setItem('rolSeleccionado', rol);
      if (rol === 'medico') {
        navigate('rolConfirmMedico');
      } else {
        navigate('rolConfirm');
      }
    };

    const irAFormularioMedico = () => {
      window.location.href = '/js/formulario-medico.html';
    };

    const seleccionarCitaParaCancelar = (cita) => { citaSeleccionadaParaCancelar.value = cita; navigate('detalleCitaCancelar'); };
    const irAMotivoCancelacion = () => { motivoCancelacion.value = ''; navigate('motivoCancelacion'); };
    
    const confirmarCancelacionConMotivo = async () => {
      if (!motivoCancelacion.value.trim()) { showToast('Escribe el motivo'); return; }
      try {
        await api.citas.cancel(citaSeleccionadaParaCancelar.value.id);
        showToast('Cita cancelada');
        await citasHook.loadCitas();
        navigate('confirmacionCancelar');
      } catch (error) {
        showToast(error.message || 'Error al cancelar');
      }
    };
    
    const volverACitasDesdeCancelacion = () => { motivoCancelacion.value = ''; citaSeleccionadaParaCancelar.value = null; navigate('citas'); };
    const seleccionarCitaHistorial = (cita) => { citaSeleccionadaHistorial.value = cita; navigate('detalleHistorialCita'); };
    const volverAHistorial = () => { citaSeleccionadaHistorial.value = null; navigate('historialCitas'); };
    const prescripcionSeleccionada = Vue.ref('receta');
    // Funciones para prescripciones
const abrirPrescripcion = (tipo, receta = null) => {
  prescripcionSeleccionada.value = tipo;
  if (tipo === 'receta' && receta) {
    expedientesHook.recetaSeleccionada.value = receta;
  }
  navigate('prescripcionDetalle');
};

const descargarPrescripcion = () => {
  const r = expedientesHook.recetaSeleccionada.value;
  if (!r) { showToast('Sin receta seleccionada'); return; }
  // Enriquecer con datos del usuario actual como fallback si la receta no los trae
  const recetaCompleta = {
    ...r,
    nombre_paciente: r.nombre_paciente || auth.currentUser.value?.nombre_completo || '—',
    id_paciente: r.id_paciente || auth.currentUser.value?.id || '—',
  };
  const blob = new Blob([generarHTMLRecetaPDF(recetaCompleta)], { type: 'text/html' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href = url; a.download = 'receta-' + r.id + '.html';
  document.body.appendChild(a); a.click();
  document.body.removeChild(a); URL.revokeObjectURL(url);
  showToast('Descargando...');
};

const generarHTMLRecetaPDF = (r) => {
  const meses = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
  const mesesCorto = ['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];

  function fmtFecha(str) {
    if (!str) return '—';
    var p = String(str).substring(0,10).split('-');
    if (p.length !== 3) return str;
    return p[2] + ' de ' + meses[parseInt(p[1])-1] + ' de ' + p[0];
  }
  function fmtFechaCorta(str) {
    if (!str) return '—';
    var p = String(str).substring(0,10).split('-');
    if (p.length !== 3) return str;
    return p[2] + '/' + p[1] + '/' + p[0];
  }
  function fmtValidez(str) {
    if (!str) return '—';
    var p = String(str).substring(0,10).split('-');
    if (p.length !== 3) return str;
    return p[2] + ' ' + mesesCorto[parseInt(p[1])-1] + '. ' + p[0];
  }

  var meds = (r.medicamentos||[]).map(function(m,i) {
    var linea = '<tr>';
    linea += '<td style="padding:10px 12px;border-bottom:1px solid #e8eef2;vertical-align:top;">';
    linea += '<div style="font-size:13px;font-weight:700;color:#004057;margin-bottom:3px;">'+(i+1)+'. '+(m.nombre_medicamento||m.nombre||'—')+'</div>';
    linea += '<div style="font-size:11px;color:#555;">Dosis: '+m.dosis+'</div>';
    linea += '<div style="font-size:11px;color:#555;">Frecuencia: '+m.frecuencia+(m.duracion?' &nbsp;|&nbsp; Duración: '+m.duracion:'')+'</div>';
    if (m.indicaciones) linea += '<div style="font-size:11px;color:#0095FF;margin-top:2px;">📌 '+m.indicaciones+'</div>';
    linea += '</td></tr>';
    return linea;
  }).join('');

  var folio = (r.id_cita !== undefined && r.id_cita !== null) ? String(r.id_cita).padStart(6,'0') : (r.id ? String(r.id).padStart(6,'0') : '------');
  var nombreMedico = (r.nombre_medico||'—').toUpperCase();
  var cedula = r.cedula_medico || '—';
  var especialidad = r.especialidad_medico || '—';
  var nombrePaciente = (r.nombre_paciente||'—').toUpperCase();
  var diagnostico = r.diagnostico || 'Sin diagnóstico registrado';
  var instrucciones = r.instrucciones_generales || '';

  return '<!DOCTYPE html>' +
'<html lang="es"><head><meta charset="UTF-8"/>' +
'<title>Receta Médica - '+folio+'</title>' +
'<link href="https://fonts.googleapis.com/css2?family=Julius+Sans+One&family=Nunito:wght@400;600;700&display=swap" rel="stylesheet"/>' +
'<style>' +
'*{margin:0;padding:0;box-sizing:border-box;}' +
'body{font-family:"Nunito",sans-serif;background:#f0f4f8;display:flex;flex-direction:column;align-items:center;padding:30px 16px;color:#222;min-height:100vh;}' +
'.receta{width:100%;max-width:720px;background:#fff;border-radius:12px;overflow:hidden;box-shadow:0 8px 40px rgba(0,64,87,0.18);}' +
'.rec-header{background:#004057;padding:24px 32px;display:flex;justify-content:space-between;align-items:flex-start;}' +
'.rec-logo{display:flex;align-items:center;gap:12px;}' +
'.rec-logo-icon{width:52px;height:52px;background:rgba(255,255,255,0.15);border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:26px;}' +
'.rec-logo-text{color:#fff;}' +
'.rec-logo-text .clinic{font-family:"Julius Sans One",sans-serif;font-size:20px;letter-spacing:3px;font-weight:700;}' +
'.rec-logo-text .sub{font-size:11px;color:rgba(255,255,255,0.65);letter-spacing:2px;margin-top:2px;}' +
'.rec-folio{text-align:right;color:#fff;}' +
'.rec-folio .label{font-size:10px;letter-spacing:3px;color:rgba(255,255,255,0.6);}' +
'.rec-folio .num{font-family:"Julius Sans One",sans-serif;font-size:28px;letter-spacing:2px;line-height:1.1;}' +
'.rec-folio .fecha{font-size:11px;color:rgba(255,255,255,0.75);margin-top:4px;}' +
'.rec-stripe{height:6px;background:linear-gradient(90deg,#0095FF 0%,#004057 100%);}' +
'.rec-medico{background:#e8f4ff;padding:14px 32px;display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #d0e8f5;}' +
'.rec-medico-nombre{font-family:"Julius Sans One",sans-serif;font-size:14px;color:#004057;letter-spacing:1px;}' +
'.rec-medico-datos{font-size:11px;color:#555;margin-top:2px;}' +
'.rec-medico-esp{background:#0095FF;color:#fff;border-radius:20px;padding:4px 14px;font-size:10px;letter-spacing:1px;font-weight:700;}' +
'.rec-body{padding:24px 32px;}' +
'.rec-section{margin-bottom:20px;}' +
'.rec-section-title{font-size:10px;letter-spacing:3px;color:#8aabb8;font-weight:700;margin-bottom:10px;text-transform:uppercase;border-bottom:1px solid #e8eef2;padding-bottom:6px;}' +
'.rec-grid{display:grid;grid-template-columns:1fr 1fr;gap:0;border:1px solid #e8eef2;border-radius:8px;overflow:hidden;margin-bottom:16px;}' +
'.rec-campo{padding:10px 16px;border-bottom:1px solid #e8eef2;}' +
'.rec-campo:nth-child(odd){border-right:1px solid #e8eef2;}' +
'.rec-campo:nth-last-child(-n+2){border-bottom:none;}' +
'.campo-lbl{font-size:9px;letter-spacing:2px;color:#8aabb8;text-transform:uppercase;margin-bottom:3px;}' +
'.campo-val{font-size:13px;font-weight:700;color:#004057;}' +
'.meds-table{width:100%;border-collapse:collapse;border:1px solid #e8eef2;border-radius:8px;overflow:hidden;}' +
'.meds-table tr:last-child td{border-bottom:none;}' +
'.meds-table tr:nth-child(even) td{background:#f8fbff;}' +
'.instrucciones{background:#fffbe6;border:1px solid #ffe082;border-radius:8px;padding:12px 16px;font-size:12px;color:#555;margin-top:12px;}' +
'.instrucciones strong{color:#004057;display:block;margin-bottom:4px;font-size:10px;letter-spacing:2px;}' +
'.rec-footer{padding:20px 32px;border-top:2px solid #004057;display:flex;justify-content:space-between;align-items:flex-end;margin-top:8px;}' +
'.firma-box{text-align:center;}' +
'.firma-line{width:180px;height:1px;background:#004057;margin:40px 0 6px;}' +
'.firma-label{font-size:9px;letter-spacing:2px;color:#8aabb8;text-transform:uppercase;}' +
'.validez-badge{background:#004057;color:#fff;border-radius:30px;padding:8px 20px;font-size:12px;letter-spacing:2px;font-family:"Julius Sans One",sans-serif;}' +
'.watermark{text-align:center;font-family:"Julius Sans One",sans-serif;font-size:11px;letter-spacing:6px;color:#ccd8e0;margin-top:8px;padding-bottom:16px;}' +
'.print-btn{margin-top:24px;padding:12px 36px;background:#004057;color:#fff;border:none;border-radius:30px;font-family:"Julius Sans One",sans-serif;font-size:14px;letter-spacing:3px;cursor:pointer;box-shadow:0 4px 16px rgba(0,64,87,0.3);}' +
'.print-btn:hover{background:#005a7a;}' +
'@media print{body{background:#fff;padding:0;}.print-btn{display:none;}.receta{box-shadow:none;border-radius:0;}}' +
'</style></head><body>' +
'<div class="receta">' +

'<div class="rec-header">' +
'<div class="rec-logo">' +
'<div class="rec-logo-icon">🩺</div>' +
'<div class="rec-logo-text">' +
'<div class="clinic">SISTEMA MÉDICO</div>' +
'<div class="sub">RECETA MÉDICA OFICIAL</div>' +
'</div></div>' +
'<div class="rec-folio">' +
'<div class="label">FOLIO</div>' +
'<div class="num">#'+folio+'</div>' +
'<div class="fecha">'+fmtFecha(r.fecha_emision)+'</div>' +
'</div></div>' +

'<div class="rec-stripe"></div>' +

'<div class="rec-medico">' +
'<div>' +
'<div class="rec-medico-nombre">'+nombreMedico+'</div>' +
'<div class="rec-medico-datos">Cédula Profesional: '+cedula+'</div>' +
'</div>' +
'<div class="rec-medico-esp">'+especialidad.toUpperCase()+'</div>' +
'</div>' +

'<div class="rec-body">' +

'<div class="rec-section">' +
'<div class="rec-section-title">Datos del Paciente</div>' +
'<div class="rec-grid">' +
'<div class="rec-campo"><div class="campo-lbl">Nombre del Paciente</div><div class="campo-val">'+nombrePaciente+'</div></div>' +
'<div class="rec-campo"><div class="campo-lbl">ID Paciente</div><div class="campo-val">'+(r.id_paciente||'—')+'</div></div>' +
'<div class="rec-campo"><div class="campo-lbl">Diagnóstico</div><div class="campo-val">'+diagnostico+'</div></div>' +
'<div class="rec-campo"><div class="campo-lbl">Fecha de Emisión</div><div class="campo-val">'+fmtFechaCorta(r.fecha_emision)+'</div></div>' +
'</div></div>' +

'<div class="rec-section">' +
'<div class="rec-section-title">Tratamiento Prescrito</div>' +
'<table class="meds-table"><tbody>'+meds+'</tbody></table>' +
(instrucciones ? '<div class="instrucciones"><strong>INSTRUCCIONES GENERALES</strong>'+instrucciones+'</div>' : '') +
'</div>' +

'</div>' +

'<div class="rec-footer">' +
'<div class="firma-box"><div class="firma-line"></div><div class="firma-label">Firma y Sello del Médico</div></div>' +
'<div class="validez-badge">VÁLIDA HASTA: '+fmtValidez(r.valida_hasta)+'</div>' +
'</div>' +

'<div class="watermark">• DOCUMENTO ORIGINAL •</div>' +
'</div>' +

'<button class="print-btn" onclick="window.print()">🖨️ &nbsp; IMPRIMIR RECETA</button>' +
'</body></html>';
};

    return {
      currentView, sidebarOpen, toastMsg, showToast,
      ...auth,
      ...citasHook,
      ...expedientesHook,
      ...pagosHook,
      fechaActual, diaSeleccionado, nombreMes, añoActual, diasCalendario,
      seleccionarDia, mesAnterior, mesSiguiente,
      navigate, handleLogin, handleRecuperar, handleLogout, handleGuardarPerfil,
      irAPago,
      pagoConsultorioForm, ticketInfo,
      irAFormularioPago, confirmarFormularioPago, irATicket, imprimirTicket, irAHomeDesdeTicket,
      pagoEnLineaForm, ticketEnLineaInfo,
      irAFormularioPagoEnLinea, confirmarPagoEnLinea, irATicketEnLinea, imprimirTicketEnLinea, irAHomeDesdeTicketEnLinea,
      motivoCancelacion, citaSeleccionadaParaCancelar,
      seleccionarCitaParaCancelar, irAMotivoCancelacion, confirmarCancelacionConMotivo, volverACitasDesdeCancelacion,
      citaSeleccionadaHistorial, seleccionarCitaHistorial, volverAHistorial,
      erroresRegistro, erroresRegistro2, errorLogin,
      validarYAvanzar, validarYRegistrar, seleccionarRol, irAFormularioMedico, prescripcionSeleccionada,
      abrirPrescripcion,
      descargarPrescripcion, prescripcionSeleccionada, generarHTMLRecetaPDF,
  abrirPrescripcion,
  descargarPrescripcion, guardarDatosContacto , recetaSeleccionada: expedientesHook.recetaSeleccionada,
    };
  },
  
  template: `
    <div class="phone-frame" style="position:relative;overflow:hidden;">
      <Toast :message="toastMsg" />
      <ModalConfirm :show="modalCancelar" title="¿Cancelar cita?" :message="getMensajeCancelar" @close="modalCancelar = false" @confirm="confirmarCancelar" />

      <!-- SIDEBAR / MENÚ HAMBURGUESA -->
      <div v-if="sidebarOpen" class="sidebar-overlay" @click="sidebarOpen = false">
        <div class="sidebar" @click.stop>
          <div class="sidebar-header">
            <div class="sidebar-avatar">👤</div>
            <div class="sidebar-user-info">
              <div class="sidebar-name">{{ currentUser?.nombre_completo || 'Paciente' }}</div>
              <div class="sidebar-role">Paciente · Clínica Médica</div>
            </div>
            <button class="sidebar-close" @click="sidebarOpen = false">✕</button>
          </div>
          <div class="sidebar-divider"></div>
          <nav class="sidebar-nav">
            <div class="sidebar-item" @click="sidebarOpen = false; navigate('home')">🏠 &nbsp; Inicio</div>
            <div class="sidebar-item" @click="sidebarOpen = false; navigate('citas')">📅 &nbsp; Citas</div>
            <div class="sidebar-item" @click="sidebarOpen = false; navigate('expedientes')">📋 &nbsp; Expedientes</div>
            <div class="sidebar-item" @click="sidebarOpen = false; navigate('pagos')">💳 &nbsp; Pagos</div>
            <div class="sidebar-item" @click="sidebarOpen = false; navigate('perfil')">👤 &nbsp; Mi Perfil</div>
            <div class="sidebar-item" @click="sidebarOpen = false; navigate('notificaciones')">🔔 &nbsp; Notificaciones</div>
          </nav>
          <div class="sidebar-divider"></div>
          <div class="sidebar-item sidebar-logout" @click="handleLogout">🚪 &nbsp; Cerrar Sesión</div>
        </div>
      </div>
      
      <!-- LOGIN -->
      <template v-if="currentView === 'login'">
        <div class="login-page">
          <div class="login-top"><span class="clinic-name">CLÍNICA</span></div>
          <div class="login-hero"><div class="hero-img-placeholder">🏥</div></div>
          <div class="login-panel">
            <label class="field-label">EMAIL:</label>
            <input class="input-field" v-model="loginForm.email" type="email" placeholder="correo@ejemplo.com" />
            <span v-if="errorLogin" class="error-message-light">{{ errorLogin }}</span>
            <label class="field-label" style="margin-top:15px;">CONTRASEÑA:</label>
            <input class="input-field dark-bg" v-model="loginForm.contrasena" type="password" placeholder="••••••••" />
            <span class="link-text" @click="navigate('recuperar')">recuperar contraseña.</span>
            <div style="margin-top: 60px;">
              <button class="btn-primary" @click="handleLogin" :disabled="isLoading">{{ isLoading ? 'Cargando...' : 'entrar' }}</button>
            </div>
            <div style="margin-top:20px;text-align:center;">
              <span class="link-text" @click="navigate('registro')">Registrarse →</span>
            </div>
          </div>
        </div>
      </template>
      
      <!-- REGISTRO PASO 1 -->
      <template v-else-if="currentView === 'registro'">
        <AppHeader title="Formulario" :showBack="true" @back="navigate('login')" />
        <div class="page-content">
          <div style="padding:20px 30px;">
            <div class="field-group">
              <label class="field-label-dark">NOMBRE</label>
              <input class="input-field-dark" v-model="regForm.nombre" type="text" placeholder="Tu nombre" />
              <span v-if="erroresRegistro.nombre" class="error-message">{{ erroresRegistro.nombre }}</span>
            </div>
            <div class="field-group">
              <label class="field-label-dark">APELLIDOS</label>
              <input class="input-field-dark" v-model="regForm.apellidos" type="text" placeholder="Tus apellidos" />
              <span v-if="erroresRegistro.apellidos" class="error-message">{{ erroresRegistro.apellidos }}</span>
            </div>
            <div class="field-group">
              <label class="field-label-dark">Contraseña</label>
              <input class="input-field-dark" v-model="regForm.contrasena" type="password" placeholder="Mínimo 6 caracteres" />
              <span v-if="erroresRegistro.contrasena" class="error-message">{{ erroresRegistro.contrasena }}</span>
            </div>
            <div class="field-group">
              <label class="field-label-dark">Email</label>
              <input class="input-field-dark" v-model="regForm.email" type="email" placeholder="correo@ejemplo.com" />
              <span v-if="erroresRegistro.email" class="error-message">{{ erroresRegistro.email }}</span>
            </div>
            <div class="field-group">
              <label class="field-label-dark">Teléfono</label>
              <div class="phone-prefix-wrap">
                <span class="phone-prefix">+52</span>
                <input class="input-field-dark" v-model="regForm.telefono" type="tel" placeholder="10 dígitos" style="padding-left:50px;" />
              </div>
              <span v-if="erroresRegistro.telefono" class="error-message">{{ erroresRegistro.telefono }}</span>
            </div>
            <div style="margin-top:40px;">
              <button class="btn-primary btn-full" @click="validarYAvanzar">REGISTRARSE →</button>
            </div>
          </div>
        </div>
      </template>
      
      <!-- ROL ASIGNADO -->
      <template v-else-if="currentView === 'rolConfirm'">
        <AppHeader title="Clínica" />
        <div class="page-content">
          <div class="role-confirm-page">
            <div class="role-badge-box"><span class="role-text">Se le asignó rol: <strong>Paciente</strong></span></div>
            <div class="role-info-box">
              <div style="text-align:center;font-size:48px;margin-bottom:20px;">🎉</div>
              <p>Favor de llenar el siguiente formulario para terminar de registrar su cuenta:</p>
            </div>
            <button class="role-form-btn" @click="navigate('registro2')">Formulario →</button>
          </div>
        </div>
      </template>
      
      <!-- SELECCIÓN DE ROL -->
      <template v-else-if="currentView === 'seleccionRol'">
        <div style="width:100%;height:90px;background:#004057;border-radius:48px 48px 0 0;display:flex;align-items:center;justify-content:center;flex-shrink:0;">
          <span style="font-family:'Julius Sans One';font-size:26px;color:#fff;letter-spacing:4px;font-weight:700;">CLÍNICA</span>
        </div>
        <div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:0 30px;">
          <p style="font-family:'Julius Sans One';font-size:22px;font-weight:700;color:#004057;text-align:center;line-height:1.4;margin-bottom:52px;">¿Cuál es tu rol en la clínica?</p>
          <div style="display:flex;flex-direction:column;gap:28px;width:100%;max-width:360px;">
            <button @click="seleccionarRol('paciente')"
              style="width:100%;height:120px;border-radius:36px;border:none;cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;background:#0095FF;box-shadow:0 6px 24px rgba(0,0,0,0.12);">
              <span style="font-size:36px;">🧑‍⚕️</span>
              <span style="font-family:'Julius Sans One';font-size:22px;font-weight:700;color:#fff;letter-spacing:3px;">PACIENTE</span>
            </button>
            <button @click="seleccionarRol('medico')"
              style="width:100%;height:120px;border-radius:36px;border:none;cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;background:#004057;box-shadow:0 6px 24px rgba(0,0,0,0.12);">
              <span style="font-size:36px;">👨‍⚕️</span>
              <span style="font-family:'Julius Sans One';font-size:22px;font-weight:700;color:#fff;letter-spacing:3px;">MÉDICO</span>
            </button>
          </div>
        </div>
        <div style="width:100%;height:90px;background:#004057;border-radius:0 0 48px 48px;flex-shrink:0;"></div>
      </template>

      <!-- ROL ASIGNADO MÉDICO -->
      <template v-else-if="currentView === 'rolConfirmMedico'">
        <AppHeader title="Clínica" />
        <div class="page-content">
          <div class="role-confirm-page">
            <div class="role-badge-box"><span class="role-text">Se le asignó rol: <strong>Médico</strong></span></div>
            <div class="role-info-box">
              <div style="text-align:center;font-size:48px;margin-bottom:20px;">👨‍⚕️</div>
              <p>Favor de llenar el siguiente formulario para terminar de registrar su cuenta:</p>
            </div>
            <button class="role-form-btn" @click="irAFormularioMedico">Formulario →</button>
          </div>
        </div>
      </template>

      <!-- REGISTRO PASO 2 -->
      <template v-else-if="currentView === 'registro2'">
        <AppHeader title="Formulario" :showBack="true" @back="navigate('rolConfirm')" />
        <div class="page-content">
          <div style="padding:20px 30px;">
            <div class="field-group">
              <label class="field-label-dark">Dirección</label>
              <input class="input-field-dark" v-model="regForm.direccion" type="text" placeholder="Calle, número, colonia" />
              <span v-if="erroresRegistro2.direccion" class="error-message">{{ erroresRegistro2.direccion }}</span>
            </div>
            <div class="field-group">
              <label class="field-label-dark">Fecha de nacimiento</label>
              <input class="input-field-dark" v-model="regForm.fecha_nacimiento" type="date" />
              <span v-if="erroresRegistro2.fecha_nacimiento" class="error-message">{{ erroresRegistro2.fecha_nacimiento }}</span>
            </div>
            <div class="field-group">
              <label class="field-label-dark">CURP</label>
              <input class="input-field-dark" v-model="regForm.curp" type="text" placeholder="18 caracteres" maxlength="18" style="text-transform:uppercase;" />
              <span v-if="erroresRegistro2.curp" class="error-message">{{ erroresRegistro2.curp }}</span>
            </div>
            <div class="field-group">
              <label class="field-label-dark">Género</label>
              <select class="select-field" v-model="regForm.genero">
                <option value="">Seleccionar...</option>
                <option value="masculino">Masculino</option>
                <option value="femenino">Femenino</option>
              </select>
              <span v-if="erroresRegistro2.genero" class="error-message">{{ erroresRegistro2.genero }}</span>
            </div>
            <span class="emergency-label">Contacto de emergencia</span>
            <div class="field-group">
              <label class="field-label-dark">Nombre del contacto</label>
              <input class="input-field-dark" v-model="regForm.contacto_emergencia_nombre" type="text" placeholder="Nombre completo" />
            </div>
            <div class="field-group">
              <label class="field-label-dark">Teléfono de emergencia</label>
              <div class="phone-prefix-wrap">
                <span class="phone-prefix">+52</span>
                <input class="input-field-dark" v-model="regForm.contacto_emergencia_telefono" type="tel" placeholder="10 dígitos" style="padding-left:50px;" />
              </div>
            </div>
            <div style="margin-top:40px;">
              <button class="btn-primary btn-full" @click="validarYRegistrar" :disabled="isLoading">{{ isLoading ? 'Registrando...' : 'REGISTRARSE' }}</button>
            </div>
          </div>
        </div>
      </template>
      
      <!-- RECUPERAR CONTRASEÑA -->
      <template v-else-if="currentView === 'recuperar'">
        <AppHeader title="Recuperar Contraseña" :showBack="true" @back="navigate('login')" />
        <div class="page-content">
          <div class="form-page-inner">
            <p style="font-family:var(--font-body);font-size:14px;color:#555;margin-bottom:20px;line-height:1.6">Ingresa tu correo electrónico registrado y te enviaremos un enlace para restablecer tu contraseña.</p>
            <div class="field-group">
              <label class="field-label-dark">Email</label>
              <input class="input-field-dark" v-model="recuperarEmail" type="email" placeholder="correo@ejemplo.com" />
            </div>
            <div style="margin-top:24px;">
              <button class="btn-primary btn-full" @click="handleRecuperar" :disabled="isLoading">{{ isLoading ? 'Enviando...' : 'Enviar enlace' }}</button>
            </div>
          </div>
        </div>
      </template>
      
      <!-- HOME -->
      <template v-else-if="currentView === 'home'">
        <AppHeader title="HOME" :showHamburger="true" :showIcon="true" @hamburger="sidebarOpen = true" @icon="navigate('perfil')" />
        <div class="page-content">
          <div class="home-page">
            <div style="margin-bottom:24px;padding:16px 0 0;">
              <p style="font-family:var(--font-title);font-size:14px;color:#888;">Bienvenido,</p>
              <p style="font-family:var(--font-title);font-size:22px;color:var(--primary);">{{ currentUser?.nombre_completo || currentUser?.nombre || 'Paciente' }}</p>
            </div>
            <div class="menu-card" @click="navigate('citas')"><div class="menu-icon">📅</div><span class="menu-label">Citas</span></div>
            <div class="menu-card" @click="navigate('expedientes')"><div class="menu-icon">📋</div><span class="menu-label">Expedientes</span></div>
            <div class="menu-card" @click="navigate('pagos')"><div class="menu-icon">💳</div><span class="menu-label">Pagos</span></div>
            <div class="menu-card" @click="navigate('perfil')"><div class="menu-icon">👤</div><span class="menu-label">Perfil</span></div>
            <div class="menu-card" @click="navigate('comunicacion')"><div class="menu-icon">💬</div><span class="menu-label">Comunicación</span></div>
          </div>
        </div>
        <BottomNav active="home" @navigate="navigate" />
      </template>
      
      <!-- CITAS MENÚ -->
      <template v-else-if="currentView === 'citas'">
        <AppHeader title="Citas" :showHamburger="true" @hamburger="sidebarOpen = true" />
        <div class="page-content">
          <div class="submenu-page">
            <div class="submenu-card" @click="navigate('agendarCita')"><div class="submenu-icon">➕</div><span class="submenu-label">Agendar citas</span></div>
            <div class="submenu-card" @click="navigate('cancelarCita')"><div class="submenu-icon">❌</div><span class="submenu-label">Cancelar citas</span></div>
            <div class="submenu-card" @click="navigate('historialCitas')"><div class="submenu-icon">📜</div><span class="submenu-label">Ver historial de citas</span></div>
          </div>
        </div>
        <BottomNav active="citas" @navigate="navigate" />
      </template>
      
      <!-- AGENDAR CITA -->
      <template v-else-if="currentView === 'agendarCita'">
        <AppHeader title="AGENDAR CITA" :showBack="true" @back="navigate('citas')" />
        <div class="page-content">
          <div class="agenda-form">
            <div class="calendario-container">
              <div class="calendario-header">
                <button class="mes-nav" @click="mesAnterior">&lt;</button>
                <span class="mes-actual">{{ nombreMes }} {{ añoActual }}</span>
                <button class="mes-nav" @click="mesSiguiente">&gt;</button>
              </div>
              <div class="dias-semana"><span>D</span><span>L</span><span>M</span><span>M</span><span>J</span><span>V</span><span>S</span></div>
              <div class="dias-grid">
                <div v-for="(dia, index) in diasCalendario" :key="index" :class="['dia-cell', dia.tipo === 'no-laborable' ? 'no-laborable' : '', dia.tipo === 'no-disponible' ? 'no-disponible' : '', dia.tipo === 'disponible' && diaSeleccionado === dia.fecha ? 'seleccionado' : '', dia.tipo === 'disponible' ? 'disponible' : '']" @click="seleccionarDia(dia)">{{ dia.numero }}</div>
              </div>
            </div>
            <div class="leyenda-calendario">
              <div class="leyenda-item"><span class="circulo hoy"></span><span>HOY</span></div>
              <div class="leyenda-item"><span class="circulo no-laborable"></span><span>NO LABORABLES</span></div>
              <div class="leyenda-item"><span class="circulo no-disponible"></span><span>NO DISPONIBLES</span></div>
            </div>
            <div class="hora-section">
              <label class="hora-label">hora</label>
              <select class="hora-select" v-model="nuevaCita.hora" @change="verificarHoraSeleccionada">
                <option value="">Seleccionar hora...</option>
                <option v-for="h in horasDisponiblesFiltradas" :key="h" :value="h">{{ h }}</option>
              </select>
              <span v-if="errorHora" class="error-message">{{ errorHora }}</span>
            </div>
            <div class="field-group">
              <label class="field-label-dark">Motivo de consulta</label>
              <textarea class="input-field-dark" v-model="nuevaCita.motivo_consulta" rows="3" style="height:auto;padding:12px;resize:none;" placeholder="Describe brevemente tu padecimiento..."></textarea>
            </div>
            <button class="btn-agendar" @click="irAPago">AGENDAR</button>
          </div>
        </div>
      </template>
      
      <!-- MÉTODO DE PAGO -->
      <template v-else-if="currentView === 'metodoPago'">
        <AppHeader title="MÉTODO DE PAGO" :showBack="true" @back="navigate('agendarCita')" />
        <div class="page-content">
          <div class="metodo-pago-container">
            <div class="resumen-cita-card">
              <div class="resumen-icono">📅</div>
              <div class="resumen-info">
                <div class="resumen-titulo">Cita agendada</div>
                <div class="resumen-detalle">{{ diaSeleccionado }} · {{ nuevaCita.hora }}</div>
              </div>
            </div>
            <div class="pago-option-card" @click="irAFormularioPago"><div class="pago-icon">🏥</div><span class="pago-label">Pago en Consultorio</span></div>
            <div class="pago-option-card" @click="irAFormularioPagoEnLinea"><div class="pago-icon">💳</div><span class="pago-label">Pago en Línea</span></div>
            <div class="pago-info-text">
              <p>💡 Al seleccionar "Pago en Consultorio", tu cita quedará pendiente de confirmación hasta realizar el pago en recepción.</p>
              <p>⚡ Con "Pago en Línea" tu cita se confirma inmediatamente.</p>
            </div>
          </div>
        </div>
      </template>
      
      <!-- FORMULARIO PAGO CONSULTORIO -->
      <template v-else-if="currentView === 'formularioPagoConsultorio'">
        <AppHeader title="PAGO EN CONSULTORIO" :showBack="true" @back="navigate('metodoPago')" />
        <div class="page-content">
          <div class="formulario-pago-page">
            <div class="form-pago-card">
              <div class="form-pago-group"><label class="form-pago-label">Monto a pagar:</label><input class="form-pago-input" v-model="pagoConsultorioForm.monto" type="number" step="0.01" placeholder="500.00" /></div>
              <div class="form-pago-group"><label class="form-pago-label">Email para el recibo:</label><input class="form-pago-input" v-model="pagoConsultorioForm.email" type="email" placeholder="correo@ejemplo.com" /></div>
            </div>
            <button class="btn-pago-confirmar" @click="confirmarFormularioPago">RECIBO </button>
          </div>
        </div>
      </template>
      
      <!-- CONFIRMACIÓN PAGO CONSULTORIO -->
      <template v-else-if="currentView === 'confirmacionPagoConsultorio'">
        <AppHeader title="CONFIRMACIÓN" :showBack="false" />
        <div class="page-content">
          <div class="confirmacion-pago-page">
            <div class="confirmacion-header-card"><span style="font-family:'Julius Sans One';font-size:20px;color:#000;padding:5px 20px;">Se confirmó su pago en el consultorio</span></div>
            <div class="confirmacion-body-card">
              <div class="confirmacion-inner-box">
                <div class="confirmacion-texto-gracias">Gracias por elegirnos<br>si quisiera recibir un recibo oprima el siguiente botón</div>
                <div class="confirmacion-detalle-cita">
                  <p><strong>Email:</strong> {{ ticketInfo.email }}</p>
                  <p><strong>Cita:</strong> {{ diaSeleccionado }} · {{ nuevaCita.hora }}</p>
                  <p><strong>Monto:</strong> {{ ticketInfo.monto }} MXN</p>
                  <p><strong>Folio:</strong> #{{ ticketInfo.folio }}</p>
                </div>
                <button class="btn-imprimir" @click="irATicket">IMPRIMIR</button>
              </div>
            </div>
          </div>
        </div>
      </template>
      
      <!-- TICKET PAGO CONSULTORIO -->
      <template v-else-if="currentView === 'ticketPago'">
        <div class="ticket-header"><div style="font-family:'Julius Sans One';font-size:22px;color:white;text-align:center;flex:1;">COMPROBANTE</div></div>
        <div class="page-content">
          <div class="ticket-page">
            <div class="ticket-content">
              <div class="ticket-preview" id="ticketImprimir">
                <div class="ticket-clinic-name">CLÍNICA MÉDICA</div>
                <div class="ticket-title">COMPROBANTE DE PAGO</div>
                <div class="ticket-info-row"><span class="ticket-info-label">Folio:</span><span class="ticket-info-value">{{ ticketInfo.folio }}</span></div>
                <div class="ticket-info-row"><span class="ticket-info-label">Fecha:</span><span class="ticket-info-value">{{ ticketInfo.fecha }}</span></div>
                <div class="ticket-info-row"><span class="ticket-info-label">Email:</span><span class="ticket-info-value">{{ ticketInfo.email }}</span></div>
                <div class="ticket-divider"></div>
                <div class="ticket-info-row"><span class="ticket-info-label">Cita:</span><span class="ticket-info-value">{{ diaSeleccionado }} · {{ nuevaCita.hora }}</span></div>
                <div class="ticket-info-row"><span class="ticket-info-label">Método:</span><span class="ticket-info-value">Pago en Consultorio</span></div>
                <div class="ticket-divider"></div>
                <div class="ticket-total">TOTAL: {{ ticketInfo.monto }} MXN</div>
                <div class="ticket-footer">Gracias por su preferencia<br>Este comprobante es válido para su cita</div>
              </div>
              <button class="btn-imprimir-ticket" @click="imprimirTicket">IMPRIMIR</button>
            </div>
          </div>
          <div class="bottom-nav"><div class="bottom-nav-item" @click="irAHomeDesdeTicket"><span>🏠</span><span class="nav-label">INICIO</span></div></div>
        </div>
      </template>
      
      <!-- FORMULARIO PAGO EN LÍNEA -->
      <template v-else-if="currentView === 'formularioPagoEnLinea'">
        <AppHeader title="PAGO EN LÍNEA" :showBack="true" @back="navigate('metodoPago')" />
        <div class="page-content">
          <div style="padding:20px;">
            <div style="background:#0095FF;border-radius:45px;padding:30px 25px;margin-bottom:20px;">
              <div class="form-pago-group"><label class="form-pago-label">Monto a pagar:</label><input class="form-pago-input" v-model="pagoEnLineaForm.monto" type="number" step="0.01" placeholder="500.00" /></div>
              <div class="form-pago-group"><label class="form-pago-label">Método de pago:</label><select class="form-pago-input" v-model="pagoEnLineaForm.metodo_pago"><option value="">Seleccionar...</option><option value="tarjeta">Tarjeta</option><option value="transferencia">Transferencia</option></select></div>
              <div class="form-pago-group"><label class="form-pago-label">Referencia (opcional):</label><input class="form-pago-input" v-model="pagoEnLineaForm.referencia" type="text" placeholder="Número de referencia" /></div>
              <div class="form-pago-group"><label class="form-pago-label">Email para el recibo:</label><input class="form-pago-input" v-model="pagoEnLineaForm.email" type="email" placeholder="correo@ejemplo.com" /></div>
            </div>
            <button style="width:100%;height:67px;background:#0095FF;border:none;border-radius:45px;font-family:'Julius Sans One';font-size:20px;color:white;cursor:pointer;" @click="confirmarPagoEnLinea">💳 PAGAR</button>
          </div>
        </div>
      </template>
      
      <!-- CONFIRMACIÓN PAGO EN LÍNEA -->
      <template v-else-if="currentView === 'confirmacionPagoEnLinea'">
        <AppHeader title="CONFIRMACIÓN" :showBack="false" />
        <div class="page-content">
          <div style="padding:20px;">
            <div style="width:359px;height:67px;background:#0095FF;border-radius:45px;margin:20px auto;display:flex;align-items:center;justify-content:center;"><span style="font-family:'Julius Sans One';font-size:20px;color:#000;padding:5px 20px;">¡Pago procesado exitosamente!</span></div>
            <div style="width:359px;height:527px;background:#0095FF;border-radius:45px;margin:20px auto;padding:20px;">
              <div style="width:278px;height:459px;background:#D9D9D9;margin:0 auto;padding:30px 20px;">
                <div style="font-family:'Julius Sans One';font-size:20px;color:#000;text-align:center;padding:20px 10px;">¡Gracias por tu pago!<br>Tu cita ha sido confirmada</div>
                <div style="margin-top:30px;font-size:14px;">
                  <p><strong>Email:</strong> {{ ticketEnLineaInfo.email }}</p>
                  <p><strong>Cita:</strong> {{ diaSeleccionado }} · {{ nuevaCita.hora }}</p>
                  <p><strong>Método:</strong> {{ ticketEnLineaInfo.metodo_pago }}</p>
                  <p><strong>Referencia:</strong> {{ ticketEnLineaInfo.referencia }}</p>
                  <p><strong>Monto:</strong> {{ ticketEnLineaInfo.monto }} MXN</p>
                  <p><strong>Folio:</strong> #{{ ticketEnLineaInfo.folio }}</p>
                </div>
                <button style="width:142px;height:67px;background:#0095FF;border-radius:45px;font-family:'Julius Sans One';font-size:20px;color:#000;cursor:pointer;display:block;margin:20px auto;" @click="irATicketEnLinea">IMPRIMIR</button>
              </div>
            </div>
          </div>
        </div>
      </template>
      
      <!-- TICKET PAGO EN LÍNEA -->
      <template v-else-if="currentView === 'ticketPagoEnLinea'">
        <div style="background:#004057;padding:7px 22px;height:71px;display:flex;align-items:center;"><div style="font-family:'Julius Sans One';font-size:22px;color:white;text-align:center;flex:1;">COMPROBANTE DE PAGO</div></div>
        <div class="page-content">
          <div style="padding:20px;">
            <div id="ticketEnLineaImprimir" style="width:100%;max-width:435px;margin:20px auto;background:white;border:2px solid #004057;border-radius:15px;padding:30px 20px;">
              <div style="font-family:'Julius Sans One';font-size:24px;color:#004057;text-align:center;">CLÍNICA MÉDICA</div>
              <div style="font-family:'Julius Sans One';font-size:18px;text-align:center;border-bottom:1px dashed #ccc;padding-bottom:15px;margin-bottom:20px;">COMPROBANTE DE PAGO EN LÍNEA</div>
              <div style="display:flex;justify-content:space-between;margin-bottom:10px;"><span>Folio:</span><span>{{ ticketEnLineaInfo.folio }}</span></div>
              <div style="display:flex;justify-content:space-between;margin-bottom:10px;"><span>Fecha:</span><span>{{ ticketEnLineaInfo.fecha }}</span></div>
              <div style="display:flex;justify-content:space-between;margin-bottom:10px;"><span>Email:</span><span>{{ ticketEnLineaInfo.email }}</span></div>
              <div style="border-top:1px dashed #ccc;margin:20px 0;"></div>
              <div style="display:flex;justify-content:space-between;margin-bottom:10px;"><span>Cita:</span><span>{{ diaSeleccionado }} · {{ nuevaCita.hora }}</span></div>
              <div style="display:flex;justify-content:space-between;margin-bottom:10px;"><span>Método:</span><span>{{ ticketEnLineaInfo.metodo_pago }}</span></div>
              <div style="display:flex;justify-content:space-between;margin-bottom:10px;"><span>Referencia:</span><span>{{ ticketEnLineaInfo.referencia }}</span></div>
              <div style="border-top:1px dashed #ccc;margin:20px 0;"></div>
              <div style="font-family:'Julius Sans One';font-size:20px;font-weight:bold;color:#004057;text-align:right;">TOTAL: {{ ticketEnLineaInfo.monto }} MXN</div>
              <div style="text-align:center;margin-top:40px;font-size:12px;color:#888;">Gracias por su pago en línea</div>
            </div>
            <button style="width:300px;height:61px;background:#0079B5;border:none;border-radius:40px;font-family:'Julius Sans One';font-size:30px;color:white;cursor:pointer;display:block;margin:20px auto;" @click="imprimirTicketEnLinea">IMPRIMIR</button>
            <div style="display:flex;justify-content:center;margin-top:20px;"><button style="padding:10px 30px;background:#004057;border:none;border-radius:20px;color:white;cursor:pointer;" @click="irAHomeDesdeTicketEnLinea">🏠 IR AL INICIO</button></div>
          </div>
        </div>
      </template>
      
      <!-- LISTA DE CITAS PARA CANCELAR -->
      <template v-else-if="currentView === 'cancelarCita'">
        <div style="display:flex;flex-direction:row;align-items:center;padding:7px 22px;gap:10px;width:100%;height:71px;background:#004057;">
          <button class="header-back" @click="navigate('citas')">←</button>
          <span style="font-family:'Julius Sans One';font-size:22px;color:white;text-align:center;flex:1;">CANCELAR CITAS</span>
          <div style="width:36px"></div>
        </div>
        <div class="page-content">
          <SearchBar v-model="searchCita" placeholder="Buscar cita..." />
          <div class="section-padding" style="padding-top:0;padding-bottom:80px;">
            <template v-if="citasFiltradas.length > 0">
              <div v-for="(cita, index) in citasFiltradas" :key="cita.id" 
                   style="width:323px;height:75px;background:#D9D9D9;border-radius:45px;margin:0 auto 20px;display:flex;align-items:center;justify-content:flex-start;padding-left:43px;cursor:pointer;"
                   @click="seleccionarCitaParaCancelar(cita)">
                <span style="font-family:'Julius Sans One';font-size:24px;color:#000;padding:5px 15px;">CITA {{ index + 1 }}</span>
              </div>
            </template>
            <div v-else class="empty-state">
              <div class="empty-icon">📅</div>
              No tienes citas activas para cancelar
            </div>
          </div>
        </div>
        <div style="position:absolute;width:100%;height:71px;bottom:0;left:0;background:#004057;display:flex;align-items:center;justify-content:center;">
          <span style="font-family:'Julius Sans One';font-size:30px;color:#FFFFFF;padding:5px 20px;">CANCELAR CITAS</span>
        </div>
      </template>
      
      <!-- DETALLE DE CITA PARA CANCELAR -->
      <template v-else-if="currentView === 'detalleCitaCancelar'">
        <div style="display:flex;flex-direction:row;align-items:center;padding:7px 22px;gap:10px;width:100%;height:71px;background:#004057;">
          <button class="header-back" @click="navigate('cancelarCita')">←</button>
          <span style="font-family:'Julius Sans One';font-size:22px;color:white;text-align:center;flex:1;">OBSERVACIONES</span>
          <div style="width:36px"></div>
        </div>
        <div class="page-content">
          <div style="padding:20px;">
            <div style="margin-bottom:15px;margin-left:20px;">
              <span style="font-family:'Julius Sans One';font-size:24px;color:#000;padding:5px 15px;">Cita {{ citaSeleccionadaParaCancelar?.id }}</span>
            </div>
            
            <div style="width:323px;min-height:500px;background:#D9D9D9;border-radius:45px;margin:0 auto;padding:30px 25px;">
              <div style="font-family:'Julius Sans One';font-size:18px;color:#000;line-height:2.2;padding:20px;">
                <p><strong>Fecha:</strong> {{ citaSeleccionadaParaCancelar?.fecha || 'No especificada' }}</p>
                <p><strong>Hora:</strong> {{ citaSeleccionadaParaCancelar?.hora || 'No especificada' }}</p>
                <p><strong>Nombre del paciente:</strong> {{ currentUser?.nombre_completo || 'Paciente' }}</p>
                <p><strong>Motivo de la cita:</strong> {{ citaSeleccionadaParaCancelar?.motivo_consulta || 'No especificado' }}</p>
                <p><strong>Doctor encargado:</strong> {{ citaSeleccionadaParaCancelar?.medico || 'Dr. Carlos García López' }}</p>
                <p><strong>Notas u observaciones:</strong> {{ citaSeleccionadaParaCancelar?.notas_adicionales || 'Sin notas' }}</p>
              </div>
            </div>
            
            <div style="display:flex;justify-content:center;margin-top:30px;margin-bottom:80px;">
              <button style="width:300px;height:61px;background:#B50000;border:none;border-radius:40px;font-family:'Julius Sans One';font-size:30px;color:#FFFFFF;cursor:pointer;"
                      @click="irAMotivoCancelacion">
                Cancelar cita
              </button>
            </div>
          </div>
        </div>
        <div style="position:absolute;width:100%;height:71px;bottom:0;left:0;background:#004057;display:flex;align-items:center;justify-content:center;">
          <span style="font-family:'Julius Sans One';font-size:30px;color:#FFFFFF;padding:5px 20px;">Observaciones</span>
        </div>
      </template>
      
      <!-- MOTIVO DE CANCELACIÓN -->
      <template v-else-if="currentView === 'motivoCancelacion'">
        <div style="display:flex;flex-direction:row;align-items:center;padding:7px 22px;gap:10px;width:100%;height:71px;background:#004057;">
          <button class="header-back" @click="navigate('detalleCitaCancelar')">←</button>
          <span style="font-family:'Julius Sans One';font-size:22px;color:white;text-align:center;flex:1;">CANCELAR CITA</span>
          <div style="width:36px"></div>
        </div>
        <div class="page-content">
          <div style="padding:20px;">
            <div style="margin-bottom:20px;margin-left:20px;">
              <span style="font-family:'Julius Sans One';font-size:24px;color:#FF0000;padding:5px 15px;">Cancelar cita</span>
            </div>
            
            <div style="text-align:center;margin-bottom:25px;">
              <p style="font-family:'Julius Sans One';font-size:20px;color:#000;padding:15px;display:inline-block;">
                ¿Por qué razón no podrá asistir a la cita?
              </p>
            </div>
            
            <div style="width:274px;min-height:300px;background:#FFFFFF;border-radius:45px;margin:0 auto;padding:30px 20px;box-shadow:0 2px 10px rgba(0,0,0,0.1);">
              <textarea 
                v-model="motivoCancelacion"
                style="width:100%;height:250px;border:none;outline:none;font-family:'Julius Sans One';font-size:18px;color:#000;resize:none;padding:10px;"
                placeholder="Escribe aquí el motivo de cancelación..."></textarea>
            </div>
            
            <div style="display:flex;justify-content:center;margin-top:30px;margin-bottom:80px;">
              <button style="width:300px;height:61px;background:#B50000;border:none;border-radius:40px;font-family:'Julius Sans One';font-size:30px;color:#FFFFFF;cursor:pointer;"
                      @click="confirmarCancelacionConMotivo">
                Cancelar cita
              </button>
            </div>
          </div>
        </div>
        <div style="position:absolute;width:100%;height:71px;bottom:0;left:0;background:#004057;display:flex;align-items:center;justify-content:center;">
          <span style="font-family:'Julius Sans One';font-size:30px;color:#FFFFFF;padding:5px 20px;">Cancelar cita</span>
        </div>
      </template>
      
      <!-- CONFIRMACIÓN DE CANCELACIÓN -->
      <template v-else-if="currentView === 'confirmacionCancelar'">
        <div style="display:flex;flex-direction:row;align-items:center;padding:7px 22px;gap:10px;width:100%;height:71px;background:#004057;">
          <span style="font-family:'Julius Sans One';font-size:22px;color:white;text-align:center;flex:1;">CONFIRMACIÓN</span>
          <div style="width:36px"></div>
        </div>
        <div class="page-content">
          <div style="padding:20px;">
            <div style="width:359px;height:67px;background:#0095FF;border-radius:45px;margin:20px auto;display:flex;align-items:center;justify-content:center;">
              <span style="font-family:'Julius Sans One';font-size:18px;color:#000;padding:5px 15px;">se canceló la cita correctamente</span>
            </div>
            
            <div style="width:359px;min-height:400px;background:#0095FF;border-radius:45px;margin:20px auto;padding:30px 20px;">
              <div style="text-align:center;padding:40px 20px;">
                <p style="font-family:'Julius Sans One';font-size:20px;color:#000;line-height:1.6;padding:30px 20px;background:#D9D9D9;border-radius:10px;">
                  Si usted pagó en línea solicitar el dinero en el siguiente apartado
                </p>
              </div>
              
              <div style="display:flex;justify-content:center;margin-top:30px;">
                <button style="width:142px;height:67px;background:#0095FF;border-radius:45px;font-family:'Julius Sans One';font-size:18px;color:#000;cursor:pointer;"
                        @click="volverACitasDesdeCancelacion">
                  Devolución
                </button>
              </div>
            </div>
          </div>
        </div>
      </template>
      
      <!-- COMUNICACIÓN -->
      <template v-else-if="currentView === 'comunicacion'">
        <AppHeader title="Comunicación" :showHamburger="true" @hamburger="sidebarOpen = true" />
        <div class="page-content">
          <div style="padding:20px;">
            <div class="empty-state"><div class="empty-icon">💬</div><p style="font-family:'Julius Sans One';font-size:18px;color:var(--primary);">Chat en desarrollo</p><p style="font-size:14px;color:#888;margin-top:10px;">Próximamente disponible</p></div>
          </div>
        </div>
      </template>
      
      <!-- LISTA DE HISTORIAL DE CITAS -->
      <template v-else-if="currentView === 'historialCitas'">
        <div style="display:flex;flex-direction:row;align-items:center;padding:7px 22px;gap:10px;width:100%;height:71px;background:#004057;">
          <button class="header-back" @click="navigate('citas')">←</button>
          <span style="font-family:'Julius Sans One';font-size:22px;color:white;text-align:center;flex:1;">HISTORIAL DE CITAS</span>
          <div style="width:36px"></div>
        </div>
        <div class="page-content">
          <SearchBar v-model="searchHistorial" placeholder="Buscar cita..." />
          <div class="section-padding" style="padding-top:0;padding-bottom:80px;">
            <template v-if="historialFiltrado.length > 0">
              <div v-for="(cita, index) in historialFiltrado" :key="cita.id" 
                   style="width:323px;height:75px;background:#D9D9D9;border-radius:45px;margin:0 auto 20px;display:flex;align-items:center;justify-content:flex-start;padding-left:43px;cursor:pointer;"
                   @click="seleccionarCitaHistorial(cita)">
                <span style="font-family:'Julius Sans One';font-size:24px;color:#000;padding:5px 15px;">CITA {{ index + 1 }}</span>
              </div>
            </template>
            <div v-else class="empty-state">
              <div class="empty-icon">📜</div>
              No tienes citas en el historial
            </div>
          </div>
        </div>
        <div style="position:absolute;width:100%;height:71px;bottom:0;left:0;background:#004057;display:flex;align-items:center;justify-content:center;">
          <span style="font-family:'Julius Sans One';font-size:30px;color:#FFFFFF;padding:5px 20px;">HISTORIAL</span>
        </div>
      </template>
      
      <!-- DETALLE DE CITA DEL HISTORIAL -->
      <template v-else-if="currentView === 'detalleHistorialCita'">
        <div style="display:flex;flex-direction:row;align-items:center;padding:7px 22px;gap:10px;width:100%;height:71px;background:#004057;">
          <button class="header-back" @click="volverAHistorial">←</button>
          <span style="font-family:'Julius Sans One';font-size:22px;color:white;text-align:center;flex:1;">DETALLES DE CITA</span>
          <div style="width:36px"></div>
        </div>
        <div class="page-content">
          <div style="padding:20px;">
            <div style="margin-bottom:15px;margin-left:20px;display:flex;align-items:center;gap:15px;">
              <span style="font-family:'Julius Sans One';font-size:24px;color:#000;padding:5px 15px;">Cita {{ citaSeleccionadaHistorial?.id }}</span>
              <span style="font-family:'Julius Sans One';font-size:16px;padding:5px 15px;border-radius:20px;"
                    :style="citaSeleccionadaHistorial?.estatus === 'completada' ? 'background:#d4f4e7;color:#0a7a45;' : 'background:#fde8e8;color:#b91c1c;'">
                {{ citaSeleccionadaHistorial?.estatus || 'completada' }}
              </span>
            </div>
            
            <div style="width:323px;min-height:500px;background:#D9D9D9;border-radius:45px;margin:0 auto;padding:30px 25px;">
              <div style="font-family:'Julius Sans One';font-size:18px;color:#000;line-height:2.2;padding:20px;">
                <p><strong>Fecha:</strong> {{ citaSeleccionadaHistorial?.fecha || 'No especificada' }}</p>
                <p><strong>Hora:</strong> {{ citaSeleccionadaHistorial?.hora || 'No especificada' }}</p>
                <p><strong>Nombre del paciente:</strong> {{ currentUser?.nombre_completo || 'Paciente' }}</p>
                <p><strong>Motivo de la cita:</strong> {{ citaSeleccionadaHistorial?.motivo_consulta || 'No especificado' }}</p>
                <p><strong>Doctor encargado:</strong> {{ citaSeleccionadaHistorial?.medico || 'Dr. Carlos García López' }}</p>
                <p><strong>Notas u observaciones:</strong> {{ citaSeleccionadaHistorial?.notas_adicionales || 'Sin notas' }}</p>
              </div>
            </div>
            
            <div style="height:80px;"></div>
          </div>
        </div>
        <div style="position:absolute;width:100%;height:71px;bottom:0;left:0;background:#004057;display:flex;align-items:center;justify-content:center;">
          <span style="font-family:'Julius Sans One';font-size:30px;color:#FFFFFF;padding:5px 20px;">DETALLES</span>
        </div>
      </template>
      
      <!-- EXPEDIENTES - REDIRIGE DIRECTO A PRESCRIPCIONES -->
      <template v-else-if="currentView === 'expedientes'">
  <!-- Este template no se mostrará porque redirigimos en el navigate -->
      </template>

<!-- PRESCRIPCIONES ACTIVAS -->
      <template v-else-if="currentView === 'prescripcionesActivas'">
  <AppHeader title="Expedientes" :showBack="true" @back="navigate('home')" />
  <div class="page-content" style="padding-bottom:80px;">
    <div class="prescripciones-page">
      
      <div class="prescripciones-grid">

        <!-- RECETAS REALES -->
        <template v-if="recetas && recetas.length > 0">
          <div class="prescripcion-card" v-for="r in recetas" :key="r.id"
               @click="abrirPrescripcion('receta', r)" style="grid-column: span 2;">
            <div class="prescripcion-header">
              <div class="prescripcion-icon">💊</div>
              <span>RECETA #{{ r.id ? String(r.id).padStart(6,"0") : "------" }}</span>
            </div>
            <div class="prescripcion-body">
              <div class="prescripcion-line primary w-100"></div>
              <div class="prescripcion-line w-75"></div>
              <div style="padding:6px 0 2px;font-size:11px;font-weight:700;color:#004057;">{{ r.nombre_medico }}</div>
              <div style="font-size:10px;color:#555;margin-bottom:4px;">{{ r.diagnostico || 'Sin diagnóstico' }}</div>
              <div style="font-size:10px;color:#0095FF;font-weight:700;">💊 {{ r.medicamentos && r.medicamentos.length }} medicamento(s)</div>
            </div>
          </div>
        </template>
        <template v-else>
          <div style="grid-column:span 2;text-align:center;padding:40px 20px;color:#8aabb8;">
            <div style="font-size:40px;margin-bottom:12px;">💊</div>
            <p style="font-family:'Julius Sans One';font-size:13px;letter-spacing:2px;">SIN RECETAS REGISTRADAS</p>
          </div>
        </template>


      </div>
    </div>
  </div>

  <!-- Barra inferior fija -->
  <div style="position:absolute;width:100%;height:71px;bottom:0;left:0;background:#004057;display:flex;align-items:center;justify-content:flex-start;padding-left:24px;gap:14px;">
    <div style="width:36px;height:36px;background:white;border-radius:8px;display:flex;align-items:center;justify-content:center;font-size:20px;">📋</div>
    <span style="font-family:'Julius Sans One';font-size:22px;color:#FFFFFF;letter-spacing:1px;">PRESCRIPCIONES ACTIVAS</span>
  </div>
      </template>

<!-- DETALLE DE PRESCRIPCIÓN -->
      <template v-else-if="currentView === 'prescripcionDetalle'">
  <AppHeader title="Detalle" :showBack="true" @back="navigate('prescripcionesActivas')" />
  <div class="page-content">
    <div class="prescripcion-detalle-page">
      
      <div class="prescripcion-documento">
        
        <!-- RECETA / CONSULTA -->
        <div v-if="prescripcionSeleccionada === 'receta' && recetaSeleccionada">
          <div class="receta-header">
            <div style="display:flex;align-items:center;gap:8px;">
              <span>💊</span>
              <span>{{ recetaSeleccionada.nombre_medico }} · {{ recetaSeleccionada.especialidad_medico }}</span>
            </div>
            <span class="receta-folio">RECETA #{{ recetaSeleccionada.id ? String(recetaSeleccionada.id).padStart(6,"0") : "------" }}</span>
          </div>

          <div style="height:10px;background:repeating-linear-gradient(90deg,#004057 0,#004057 2px,#fff 2px,#fff 5px);margin-bottom:12px;border-radius:2px;"></div>

          <div class="receta-clinica">
            <strong style="font-size:12px;color:var(--primary);">{{ recetaSeleccionada.nombre_medico }}</strong><br>
            Cédula Prof. {{ recetaSeleccionada.cedula_medico }}
          </div>

          <div class="receta-grid-3">
            <div class="receta-campo"><div class="campo-label">Paciente</div><div class="campo-valor">{{ recetaSeleccionada.nombre_paciente || currentUser?.nombre_completo }}</div></div>
            <div class="receta-campo"><div class="campo-label">Folio</div><div class="campo-valor">#{{ recetaSeleccionada.id ? String(recetaSeleccionada.id).padStart(6,"0") : "------" }}</div></div>
            <div class="receta-campo"><div class="campo-label">Emisión</div><div class="campo-valor">{{ recetaSeleccionada.fecha_emision ? recetaSeleccionada.fecha_emision.substring(0,10) : '—' }}</div></div>
          </div>

          <div class="receta-grid-2">
            <div class="receta-campo"><div class="campo-label">Diagnóstico</div><div class="campo-valor">{{ recetaSeleccionada.diagnostico || '—' }}</div></div>
            <div class="receta-campo"><div class="campo-label">Válida hasta</div><div class="campo-valor">{{ recetaSeleccionada.valida_hasta ? recetaSeleccionada.valida_hasta.substring(0,10) : '—' }}</div></div>
          </div>

          <div class="receta-seccion-titulo">Tratamiento</div>

          <div class="receta-medicamento-item" v-for="(m, i) in recetaSeleccionada.medicamentos" :key="i">
            <div class="med-nombre">{{ i+1 }}. {{ m.nombre_medicamento || m.nombre }} · {{ m.dosis }}</div>
            <div class="med-dosis">{{ m.frecuencia }}{{ m.duracion ? ' · ' + m.duracion : '' }}</div>
            <div v-if="m.indicaciones" style="font-size:10px;color:#666;margin-top:2px;">{{ m.indicaciones }}</div>
          </div>

          <div v-if="recetaSeleccionada.instrucciones_generales" style="font-size:10px;color:#666;margin-top:10px;">
            Instrucciones: {{ recetaSeleccionada.instrucciones_generales }}
          </div>

          <div class="receta-firmas">
            <div class="receta-firma"><div class="linea-firma"></div><div class="firma-label">Firma del Médico</div></div>
            <div class="receta-firma"><div class="linea-firma"></div><div class="firma-label">Sello</div></div>
          </div>

          <div class="receta-watermark">ORIGINAL</div>
        </div>
        
        <!-- XRAY -->
        <div v-else-if="prescripcionSeleccionada === 'xray'" class="xray-detalle">
          <div class="xray-icono">🖐</div>
          <div class="xray-tipo">Radiografía · Mano Derecha</div>
          <div class="xray-fecha">21/04/2026 · 10:35 HRS</div>
          <div style="color: #3a8a8a; font-size: 10px; margin-top: 20px; text-align: center;">
            Dr. Carlos García López · Medicina General
          </div>
        </div>
        
        <!-- LABORATORIO -->
        <div v-else-if="prescripcionSeleccionada === 'lab'">
          <div class="laboratorio-header">Análisis Clínico · Biometría Hemática</div>
          
          <div class="laboratorio-fila"><span class="lab-parametro">Glucosa</span><span class="lab-valor">95 mg/dL</span><span class="lab-referencia">70–99</span></div>
          <div class="laboratorio-fila"><span class="lab-parametro">Hemoglobina</span><span class="lab-valor">14.2 g/dL</span><span class="lab-referencia">12–16</span></div>
          <div class="laboratorio-fila"><span class="lab-parametro">Plaquetas</span><span class="lab-valor">232 K/µL</span><span class="lab-referencia">150–400</span></div>
          <div class="laboratorio-fila"><span class="lab-parametro">Leucocitos</span><span class="lab-valor">7.1 K/µL</span><span class="lab-referencia">4.5–11</span></div>
          <div class="laboratorio-fila"><span class="lab-parametro">Eritrocitos</span><span class="lab-valor">4.8 M/µL</span><span class="lab-referencia">4.2–5.4</span></div>
          <div class="laboratorio-fila"><span class="lab-parametro">Colesterol Total</span><span class="lab-valor">188 mg/dL</span><span class="lab-referencia">&lt;200</span></div>
          <div class="laboratorio-fila"><span class="lab-parametro">Triglicéridos</span><span class="lab-valor">145 mg/dL</span><span class="lab-referencia">&lt;150</span></div>
          <div class="laboratorio-fila"><span class="lab-parametro">Creatinina</span><span class="lab-valor">0.9 mg/dL</span><span class="lab-referencia">0.7–1.2</span></div>
          
          <div style="margin-top: 20px; padding-top: 15px; border-top: 1px solid #ddd; text-align: center; font-size: 10px; color: #888;">
            Fecha de estudio: 21/04/2026 · Laboratorio Central
          </div>
        </div>
        
      </div>
      
      <!-- Botones de acción -->
      <div class="prescripcion-acciones">
        <button class="btn-prescripcion" @click="descargarPrescripcion">
          <span class="btn-icono">⬇️</span>
          <span>Descargar</span>
        </button>
        <button class="btn-prescripcion regresar" @click="navigate('prescripcionesActivas')">
          <span class="btn-icono">🔄</span>
          <span>Regresar</span>
        </button>
      </div>
      
    </div>
  </div>
      </template>

<!-- EXPEDIENTES CLÍNICOS -->
      <template v-else-if="currentView === 'expedientesClinicos'">
  <AppHeader title="Expedientes Clínicos" :showBack="true" @back="navigate('expedientes')" />
  <div class="page-content">
    <SearchBar v-model="searchExpediente" placeholder="Buscar..." />
    <div class="section-padding" style="padding-top:0">
      <div v-for="exp in expedientesFiltrados" :key="exp.id" class="expediente-card">
        <div class="exp-title">Expediente Clínico</div>
        <div class="exp-date">Dr. {{ exp.medico }} · {{ new Date(exp.fecha_actualizacion).toLocaleDateString() }}</div>
        <div class="exp-body">{{ exp.notas_adicionales || 'Sin notas adicionales' }}</div>
      </div>
      <div v-if="expedientesFiltrados.length === 0" class="empty-state">
        <div class="empty-icon">📋</div>
        No tienes expedientes clínicos
      </div>
    </div>
  </div>
      </template>

<!-- ESTUDIOS DE LABORATORIO -->
      <template v-else-if="currentView === 'estudiosLaboratorio'">
  <AppHeader title="Estudios de Laboratorio" :showBack="true" @back="navigate('expedientes')" />
  <div class="page-content">
    <div class="prescripciones-page">
      <div class="prescripciones-grid">
        <div class="prescripcion-card" @click="abrirPrescripcion('lab')">
          <div class="prescripcion-header">
            <div class="prescripcion-icon">🔬</div>
            <span>BIOMETRÍA HEMÁTICA</span>
          </div>
          <div class="prescripcion-body">
            <div class="prescripcion-line primary w-100"></div>
            <div class="prescripcion-line w-75"></div>
            <div class="prescripcion-line w-50"></div>
            <div class="prescripcion-line primary w-100"></div>
          </div>
        </div>
      </div>
    </div>
  </div>
      </template>

<!-- ESTUDIOS DE IMAGEN -->
      <template v-else-if="currentView === 'estudiosImagen'">
  <AppHeader title="Estudios de Imagen" :showBack="true" @back="navigate('expedientes')" />
  <div class="page-content">
    <div class="prescripciones-page">
      <div class="prescripciones-grid">
        <div class="prescripcion-card xray-card" @click="abrirPrescripcion('xray')">
          <div class="prescripcion-header">
            <div class="prescripcion-icon" style="background: rgba(255,255,255,0.2);">🦴</div>
            <span style="color: white;">RADIOGRAFÍA MANO</span>
          </div>
          <div class="xray-content">🖐</div>
        </div>
      </div>
    </div>
  </div>
      </template>


      
      <!-- PAGOS -->
      <template v-else-if="currentView === 'pagos'">
        <AppHeader title="Pagos" :showHamburger="true" @hamburger="sidebarOpen = true" />
        <div class="page-content">
          <div class="submenu-page" style="padding-bottom:0"><div class="submenu-card" @click="navigate('historialPagos')"><div class="submenu-icon">📜</div><span class="submenu-label">Historial de pagos</span></div></div>
          <div class="section-padding">
            <p style="font-family:var(--font-title);font-size:16px;color:var(--primary);margin-bottom:12px">Últimas transacciones</p>
            <div v-for="pago in pagos.slice(0, 3)" :key="pago.id" class="pago-card">
              <div class="pago-icon">💳</div>
              <div class="pago-info"><div class="pago-desc">Cita #{{ pago.id_cita }}</div><div class="pago-date">{{ new Date(pago.fecha_pago).toLocaleDateString() }}</div></div>
              <div class="pago-amount">{{ pago.monto }}</div>
            </div>
          </div>
        </div>
      </template>
      
      <!-- HISTORIAL PAGOS -->
      <template v-else-if="currentView === 'historialPagos'">
        <AppHeader title="Historial de Pagos" :showBack="true" @back="navigate('pagos')" />
        <div class="page-content">
          <div class="section-padding">
            <div v-for="pago in pagos" :key="pago.id" class="pago-card">
              <div class="pago-icon">💳</div>
              <div class="pago-info"><div class="pago-desc">Cita #{{ pago.id_cita }}</div><div class="pago-date">{{ new Date(pago.fecha_pago).toLocaleDateString() }}</div></div>
              <div class="pago-amount">{{ pago.monto }}</div>
            </div>
          </div>
        </div>
      </template>
      
      <!-- PERFIL -->
      <template v-else-if="currentView === 'perfil'">
        <AppHeader title="Mi Perfil" :showHamburger="true" @hamburger="sidebarOpen = true" />
        <div class="page-content">
          <div class="perfil-page">
            <div class="perfil-avatar">👤</div>
            <div class="perfil-name">{{ currentUser?.nombre_completo || 'Paciente' }}</div>
            <div class="perfil-role">Paciente · Clínica Médica</div>
            <div class="info-row"><span class="info-key">Email</span><span class="info-val">{{ currentUser?.email }}</span></div>
            <div class="info-row"><span class="info-key">Teléfono</span><span class="info-val">{{ currentUser?.telefono }}</span></div>
            <div class="info-row"><span class="info-key">Dirección</span><span class="info-val">{{ currentUser?.direccion || 'No registrada' }}</span></div>
            <div class="info-row"><span class="info-key">CURP</span><span class="info-val">{{ currentUser?.curp || 'No registrado' }}</span></div>
            <div class="info-row"><span class="info-key">F. Nacimiento</span><span class="info-val">{{ currentUser?.fecha_nacimiento ? currentUser.fecha_nacimiento.substring(0,10) : 'No registrada' }}</span></div>
            <div class="info-row"><span class="info-key">Género</span><span class="info-val">{{ generoLabel }}</span></div>
            <div style="margin-top:18px;margin-bottom:6px;font-family:var(--font-title);font-size:13px;color:var(--red);letter-spacing:1px;">CONTACTO DE EMERGENCIA</div>
            <div class="info-row"><span class="info-key">Nombre</span><span class="info-val">{{ currentUser?.contacto_emergencia_nombre || 'No registrado' }}</span></div>
            <div class="info-row"><span class="info-key">Teléfono</span><span class="info-val">{{ currentUser?.contacto_emergencia_telefono || 'No registrado' }}</span></div>
            <button class="btn-primary btn-full" style="margin-top:28px" @click="initEditForm(); navigate('editarPerfil')">✏️ Editar Perfil</button>
            <button class="btn-primary btn-full" style="margin-top:12px;background:var(--red)" @click="handleLogout">🚪 Cerrar Sesión</button>
          </div>
        </div>
        <BottomNav active="perfil" @navigate="navigate" />
      </template>
      
      <!-- EDITAR PERFIL - ACTUALIZAR DATOS DE CONTACTO -->
      <template v-else-if="currentView === 'editarPerfil'">
  <div style="display:flex;flex-direction:row;align-items:center;padding:7px 22px;gap:10px;width:100%;height:71px;background:#004057;">
    <button class="header-back" @click="navigate('perfil')">←</button>
    <span style="font-family:'Julius Sans One';font-size:22px;color:white;text-align:center;flex:1;">EDITAR PERFIL</span>
    <div style="width:36px"></div>
  </div>
  
  <div class="page-content">
    <div style="padding:20px 24px;padding-bottom:100px;">
      
      <!-- Título -->
      <div style="margin-bottom:15px;">
        <span style="font-family:'Julius Sans One';font-size:24px;color:#000;padding:5px 0;">Actualizar datos de contacto</span>
      </div>
      
      <!-- Teléfono -->
      <div style="margin-bottom:18px;">
        <label style="font-family:'Julius Sans One';font-size:25px;color:#000;display:block;margin-bottom:8px;">Teléfono</label>
        <div style="position:relative;">
          <span style="position:absolute;left:15px;top:50%;transform:translateY(-50%);font-family:'Julius Sans One';font-size:30px;color:#000;">+52</span>
          <input class="input-field-dark" v-model="editForm.telefono" type="tel" placeholder="10 dígitos" style="width:100%;height:59px;padding-left:60px;border:1px solid #000;border-radius:10px;" />
        </div>
      </div>
      
      <!-- Email -->
      <div style="margin-bottom:18px;">
        <label style="font-family:'Julius Sans One';font-size:25px;color:#000;display:block;margin-bottom:8px;">Email</label>
        <input class="input-field-dark" v-model="editForm.email" type="email" placeholder="correo@ejemplo.com" style="width:100%;height:59px;border:1px solid #000;border-radius:10px;" />
      </div>
      
      <!-- Dirección -->
      <div style="margin-bottom:18px;">
        <label style="font-family:'Julius Sans One';font-size:25px;color:#000;display:block;margin-bottom:8px;">Dirección</label>
        <input class="input-field-dark" v-model="editForm.direccion" type="text" placeholder="Calle, número, colonia" style="width:100%;height:59px;border:1px solid #000;border-radius:10px;" />
      </div>
      
      <!-- Contacto de emergencia (título en rojo) -->
      <div style="margin:25px 0 10px;">
        <span style="font-family:'Julius Sans One';font-size:25px;color:#F20000;">Contacto de emergencia</span>
      </div>
      
      <!-- Nombre del contacto -->
      <div style="margin-bottom:18px;">
        <label style="font-family:'Julius Sans One';font-size:25px;color:#000;display:block;margin-bottom:8px;">Nombre:</label>
        <input class="input-field-dark" v-model="editForm.contacto_emergencia_nombre" type="text" placeholder="Nombre completo del contacto" style="width:100%;height:59px;border:1px solid #000;border-radius:10px;" />
      </div>
      
      <!-- Teléfono del contacto -->
      <div style="margin-bottom:18px;">
        <label style="font-family:'Julius Sans One';font-size:25px;color:#000;display:block;margin-bottom:8px;">Teléfono</label>
        <div style="position:relative;">
          <span style="position:absolute;left:15px;top:50%;transform:translateY(-50%);font-family:'Julius Sans One';font-size:30px;color:#000;">+52</span>
          <input class="input-field-dark" v-model="editForm.contacto_emergencia_telefono" type="tel" placeholder="10 dígitos" style="width:100%;height:59px;padding-left:60px;border:1px solid #000;border-radius:10px;" />
        </div>
      </div>
      
      <!-- Botón Actualizar -->
      <div style="display:flex;justify-content:center;margin-top:40px;">
        <button style="width:300px;height:61px;background:#0079B5;border:none;border-radius:40px;font-family:'Julius Sans One';font-size:30px;color:#FFFFFF;cursor:pointer;"
                @click="guardarDatosContacto">
          Actualizar
        </button>
      </div>
      
    </div>
  </div>
  
  <!-- Barra inferior -->
  <div style="position:absolute;width:100%;height:71px;bottom:0;left:0;background:#004057;display:flex;align-items:center;justify-content:flex-start;padding-left:24px;">
    <span style="font-family:'Julius Sans One';font-size:30px;color:#FFFFFF;">Actualizar</span>
  </div>
      </template>
      
      <!-- NOTIFICACIONES -->
      <template v-else-if="currentView === 'notificaciones'">
        <AppHeader title="Notificaciones" :showHamburger="true" @hamburger="sidebarOpen = true" />
        <div class="page-content">
          <div class="empty-state"><div class="empty-icon">🔔</div><p>No tienes notificaciones</p></div>
        </div>
        <BottomNav active="notificaciones" @navigate="navigate" />
      </template>
      
    </div>
  `
};

// ============ ESTILOS SIDEBAR ============
const sidebarStyles = document.createElement('style');
sidebarStyles.textContent = `
  .sidebar-overlay {
    position: absolute; inset: 0; background: rgba(0,0,0,0.45);
    z-index: 1000; display: flex; align-items: stretch;
    border-radius: inherit;
    overflow: hidden;
  }
  .sidebar {
    width: 80%; max-width: 280px; background: #fff;
    display: flex; flex-direction: column; padding: 0;
    box-shadow: 4px 0 24px rgba(0,0,0,0.18);
    animation: slideInLeft 0.22s ease;
    height: 100%;
  }
  @keyframes slideInLeft {
    from { transform: translateX(-100%); }
    to   { transform: translateX(0); }
  }
  .sidebar-header {
    background: #004057; padding: 28px 20px 20px;
    display: flex; align-items: center; gap: 14px; position: relative;
  }
  .sidebar-avatar {
    font-size: 36px; background: rgba(255,255,255,0.15);
    border-radius: 50%; width: 52px; height: 52px;
    display: flex; align-items: center; justify-content: center;
    flex-shrink: 0;
  }
  .sidebar-user-info { flex: 1; overflow: hidden; }
  .sidebar-name {
    font-family: 'Julius Sans One', sans-serif; font-size: 15px;
    color: #fff; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  }
  .sidebar-role { font-size: 11px; color: rgba(255,255,255,0.65); margin-top: 3px; }
  .sidebar-close {
    position: absolute; top: 14px; right: 14px;
    background: none; border: none; color: rgba(255,255,255,0.8);
    font-size: 18px; cursor: pointer; padding: 4px 8px;
  }
  .sidebar-divider { height: 1px; background: #e8edf0; margin: 0; }
  .sidebar-nav { flex: 1; padding: 10px 0; overflow-y: auto; }
  .sidebar-item {
    padding: 15px 28px; font-family: 'Julius Sans One', sans-serif;
    font-size: 16px; color: #004057; cursor: pointer;
    transition: background 0.15s;
  }
  .sidebar-item:hover { background: #eef5f9; }
  .sidebar-logout { color: #c0392b; }
`;
document.head.appendChild(sidebarStyles);

// Montar aplicación
Vue.createApp(App).mount('#app');