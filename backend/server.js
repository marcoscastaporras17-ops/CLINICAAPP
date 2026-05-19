const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const { Pool } = require('pg');

dotenv.config();

const app = express();

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(__dirname + '/frontend/js'));
app.use(express.static(__dirname + '/frontend'));

const pool = new Pool({
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
});

pool.on('connect', (client) => {
  client.query("SET TIME ZONE 'America/Mexico_City'");
});

pool.connect((err, client, release) => {
  if (err) {
    console.error('❌ Error conectando a PostgreSQL:', err.stack);
  } else {
    console.log('✅ Conectado a PostgreSQL en:', process.env.DB_HOST);
    release();
  }
});

app.use((req, res, next) => {
  req.pool = pool;
  next();
});

// Importar rutas
const authRoutes              = require('./routes/auth');
const citasRoutes             = require('./routes/citas');
const expedientesRoutes       = require('./routes/expedientes');
const pagosRoutes             = require('./routes/pagos');
const recetasRoutes           = require('./routes/recetas');
const expedientesMedicoRoutes = require('./routes/expedientes-medico');
const diagnosticoRouter       = require('./routes/diagnostico');
const notasEvolucionRouter    = require('./routes/notas-evolucion');
const citasMedicoRouter       = require('./routes/citas-medico');
const cerrarExpedienteRouter  = require('./routes/cerrar-expediente'); // ← NUEVO

// Usar rutas
app.use('/api/auth',               authRoutes);
app.use('/api/citas-medico',       citasMedicoRouter);
app.use('/api/citas',              citasRoutes);
app.use('/api/expedientes',        expedientesRoutes);
app.use('/api/pagos',              pagosRoutes);
app.use('/api/recetas',            recetasRoutes);
app.use('/api/expedientes-medico', expedientesMedicoRoutes);
app.use('/api/diagnostico',        diagnosticoRouter);
app.use('/api/notas-evolucion',    notasEvolucionRouter);
app.use('/api/cerrar-expediente',  cerrarExpedienteRouter); // ← NUEVO

app.get('/api/health', (req, res) => {
  res.json({ status: 'OK', message: 'API Clínica funcionando', timestamp: new Date() });
});

app.use((req, res) => {
  res.status(404).json({ error: 'Ruta no encontrada' });
});

app.use((err, req, res, next) => {
  console.error('Error:', err);
  res.status(500).json({ error: 'Error interno del servidor', details: err.message });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`🚀 Servidor corriendo en http://localhost:${PORT}`);
  console.log(`📝 API disponible en http://localhost:${PORT}/api`);
});
