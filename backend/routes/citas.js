const express = require('express');
const { authenticateToken } = require('./auth');
const router = express.Router();

// Obtener todas las citas del paciente
router.get('/', authenticateToken, async (req, res) => {
  try {
    const result = await req.pool.query(
      `SELECT c.*, m.nombre_completo as medico, m.especialidad
       FROM Citas c
       JOIN Medicos m ON c.id_medico = m.id
       WHERE c.id_paciente = $1 AND c.estatus NOT IN ('cancelada', 'completada', 'no_asistio')
       ORDER BY c.fecha_cita ASC`,
      [req.user.id]
    );

    // Formatear fechas para el frontend
    const citas = result.rows.map(cita => ({
      ...cita,
      fecha: cita.fecha_cita.toISOString().split('T')[0],
      hora: cita.fecha_cita.toTimeString().slice(0, 5)
    }));

    res.json(citas);
  } catch (error) {
    console.error('Error obteniendo citas:', error);
    res.status(500).json({ error: 'Error al obtener citas' });
  }
});

// Obtener historial de citas
router.get('/historial', authenticateToken, async (req, res) => {
  try {
    const result = await req.pool.query(
      `SELECT c.*, m.nombre_completo as medico, m.especialidad
       FROM Citas c
       JOIN Medicos m ON c.id_medico = m.id
       WHERE c.id_paciente = $1 AND c.estatus IN ('completada', 'cancelada', 'no_asistio')
       ORDER BY c.fecha_cita DESC`,
      [req.user.id]
    );

    const citas = result.rows.map(cita => ({
      ...cita,
      fecha: cita.fecha_cita.toISOString().split('T')[0],
      hora: cita.fecha_cita.toTimeString().slice(0, 5),
      estado: cita.estatus
    }));

    res.json(citas);
  } catch (error) {
    console.error('Error obteniendo historial:', error);
    res.status(500).json({ error: 'Error al obtener historial' });
  }
});

// Crear nueva cita
router.post('/', authenticateToken, async (req, res) => {
  const { id_medico, fecha_cita, motivo_consulta, tipo_cita, duracion_minutos, notas_adicionales } = req.body;

  try {
    const result = await req.pool.query(
      `INSERT INTO Citas (id_paciente, id_medico, fecha_cita, motivo_consulta, tipo_cita, duracion_minutos, notas_adicionales, estatus)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'programada')
       RETURNING *`,
      [req.user.id, id_medico, fecha_cita, motivo_consulta, tipo_cita || 'primera_vez', duracion_minutos || 30, notas_adicionales]
    );

    // Crear notificación
    await req.pool.query(
      `INSERT INTO Notificaciones (id_paciente, titulo, mensaje, tipo)
       VALUES ($1, $2, $3, $4)`,
      [req.user.id, 'Cita agendada', `Tu cita ha sido agendada para el ${new Date(fecha_cita).toLocaleString()}`, 'cita']
    );

    res.status(201).json({
      message: 'Cita agendada exitosamente',
      cita: result.rows[0]
    });
  } catch (error) {
    console.error('Error creando cita:', error);
    res.status(500).json({ error: 'Error al agendar cita' });
  }
});

// Cancelar cita
router.put('/:id/cancel', authenticateToken, async (req, res) => {
  const { id } = req.params;

  try {
    // Verificar que la cita pertenece al paciente
    const checkResult = await req.pool.query(
      'SELECT * FROM Citas WHERE id = $1 AND id_paciente = $2',
      [id, req.user.id]
    );

    if (checkResult.rows.length === 0) {
      return res.status(404).json({ error: 'Cita no encontrada' });
    }

    const result = await req.pool.query(
      `UPDATE Citas SET estatus = 'cancelada' WHERE id = $1 RETURNING *`,
      [id]
    );

    // Crear notificación
    await req.pool.query(
      `INSERT INTO Notificaciones (id_paciente, titulo, mensaje, tipo)
       VALUES ($1, $2, $3, $4)`,
      [req.user.id, 'Cita cancelada', 'Tu cita ha sido cancelada', 'cita']
    );

    res.json({
      message: 'Cita cancelada exitosamente',
      cita: result.rows[0]
    });
  } catch (error) {
    console.error('Error cancelando cita:', error);
    res.status(500).json({ error: 'Error al cancelar cita' });
  }
});

// Obtener médicos disponibles
router.get('/doctores', authenticateToken, async (req, res) => {
  try {
    const result = await req.pool.query(
      `SELECT id, nombre_completo, especialidad, horario_atencion
       FROM Medicos 
       WHERE estatus = 'activo'
       ORDER BY nombre_completo`
    );

    res.json(result.rows);
  } catch (error) {
    console.error('Error obteniendo médicos:', error);
    res.status(500).json({ error: 'Error al obtener médicos' });
  }
});

// Obtener especialidades (desde la tabla Médicos)
router.get('/especialidades', authenticateToken, async (req, res) => {
  try {
    const result = await req.pool.query(
      `SELECT DISTINCT especialidad as id, especialidad as nombre
       FROM Medicos 
       WHERE estatus = 'activo'
       ORDER BY especialidad`
    );

    res.json(result.rows);
  } catch (error) {
    console.error('Error obteniendo especialidades:', error);
    res.status(500).json({ error: 'Error al obtener especialidades' });
  }
});

// Obtener médicos por especialidad
router.get('/doctores/especialidad/:especialidad', authenticateToken, async (req, res) => {
  const { especialidad } = req.params;

  try {
    const result = await req.pool.query(
      `SELECT id, nombre_completo, especialidad, horario_atencion
       FROM Medicos 
       WHERE estatus = 'activo' AND especialidad = $1
       ORDER BY nombre_completo`,
      [especialidad]
    );

    res.json(result.rows);
  } catch (error) {
    console.error('Error obteniendo médicos por especialidad:', error);
    res.status(500).json({ error: 'Error al obtener médicos' });
  }
});

// Obtener horas ocupadas para un médico en una fecha específica
router.get('/horas-ocupadas', authenticateToken, async (req, res) => {
  const { fecha, id_medico } = req.query;

  if (!fecha || !id_medico) {
    return res.status(400).json({ error: 'Se requiere fecha e id_medico' });
  }

  try {
    const result = await req.pool.query(
      `SELECT fecha_cita
       FROM Citas
       WHERE id_medico = $1
         AND DATE(fecha_cita AT TIME ZONE 'America/Mexico_City') = $2::date
         AND estatus NOT IN ('cancelada', 'no_asistio')`,
      [id_medico, fecha]
    );

    // Extraer hora en formato HH:MM usando zona horaria México
    const horas = result.rows.map(row => {
      const d = new Date(row.fecha_cita);
      // Formatear en hora local México
      return d.toLocaleTimeString('es-MX', {
        timeZone: 'America/Mexico_City',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
      });
    });

    res.json({ horas });
  } catch (error) {
    console.error('Error obteniendo horas ocupadas:', error);
    res.status(500).json({ error: 'Error al obtener horas ocupadas' });
  }
});

module.exports = router;