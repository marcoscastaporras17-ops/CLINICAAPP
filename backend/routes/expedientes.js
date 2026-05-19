const express = require('express');
const { authenticateToken } = require('./auth');
const router = express.Router();

// Obtener expedientes del paciente
router.get('/', authenticateToken, async (req, res) => {
  try {
    const result = await req.pool.query(
      `SELECT e.*, m.nombre_completo as medico
       FROM Expedientes_clinicos e
       JOIN Medicos m ON e.id_medico_responsable = m.id
       WHERE e.id_paciente = $1
       ORDER BY e.fecha_actualizacion DESC`,
      [req.user.id]
    );

    res.json(result.rows);
  } catch (error) {
    console.error('Error obteniendo expedientes:', error);
    res.status(500).json({ error: 'Error al obtener expedientes' });
  }
});

// Crear o actualizar expediente
router.post('/', authenticateToken, async (req, res) => {
  const { alergias, antecedentes_patologicos, antecedentes_familiares, id_medico_responsable, notas_adicionales } = req.body;

  try {
    // Verificar si ya existe un expediente
    const existing = await req.pool.query(
      'SELECT id FROM Expedientes_clinicos WHERE id_paciente = $1',
      [req.user.id]
    );

    let result;
    if (existing.rows.length > 0) {
      // Actualizar
      result = await req.pool.query(
        `UPDATE Expedientes_clinicos 
         SET alergias = $1, antecedentes_patologicos = $2, antecedentes_familiares = $3,
             id_medico_responsable = $4, notas_adicionales = $5, usuario_actualizacion = $6
         WHERE id_paciente = $7
         RETURNING *`,
        [alergias, antecedentes_patologicos, antecedentes_familiares, id_medico_responsable, notas_adicionales, req.user.email, req.user.id]
      );
    } else {
      // Crear nuevo
      result = await req.pool.query(
        `INSERT INTO Expedientes_clinicos 
         (id_paciente, alergias, antecedentes_patologicos, antecedentes_familiares, id_medico_responsable, notas_adicionales, usuario_actualizacion)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING *`,
        [req.user.id, alergias, antecedentes_patologicos, antecedentes_familiares, id_medico_responsable, notas_adicionales, req.user.email]
      );
    }

    res.json({
      message: 'Expediente guardado exitosamente',
      expediente: result.rows[0]
    });
  } catch (error) {
    console.error('Error guardando expediente:', error);
    res.status(500).json({ error: 'Error al guardar expediente' });
  }
});

// Obtener recetas/prescripciones del paciente
router.get('/prescripciones', authenticateToken, async (req, res) => {
  try {
    const result = await req.pool.query(
      `SELECT r.*, m.nombre_completo as medico,
              dr.dosis, dr.frecuencia, dr.duracion, dr.indicaciones,
              inv.nombre_medicamento
       FROM Recetas_medicas r
       JOIN Medicos m ON r.id_medico = m.id
       JOIN Detalle_Receta dr ON dr.id_receta = r.id
       JOIN Inventario_medicamentos inv ON dr.id_medicamento = inv.id
       WHERE r.id_paciente = $1 AND r.valida_hasta >= CURRENT_DATE
       ORDER BY r.fecha_emision DESC`,
      [req.user.id]
    );

    res.json(result.rows);
  } catch (error) {
    console.error('Error obteniendo prescripciones:', error);
    res.status(500).json({ error: 'Error al obtener prescripciones' });
  }
});

// Obtener historial médico completo
router.get('/historial', authenticateToken, async (req, res) => {
  try {
    const result = await req.pool.query(
      `SELECT h.*, m.nombre_completo as medico, c.fecha_cita, c.motivo_consulta, c.diagnostico
       FROM Historial_Medico_Paciente h
       JOIN Medicos m ON h.id_medico = m.id
       JOIN Citas c ON h.id_cita = c.id
       WHERE h.id_paciente = $1
       ORDER BY h.fecha_consulta DESC`,
      [req.user.id]
    );

    res.json(result.rows);
  } catch (error) {
    console.error('Error obteniendo historial:', error);
    res.status(500).json({ error: 'Error al obtener historial médico' });
  }
});

module.exports = router;