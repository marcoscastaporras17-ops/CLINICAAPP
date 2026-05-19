const express = require('express');
const { authenticateToken } = require('./auth');
const router = express.Router();

// ─── GET pacientes dados de baja (estatus = 'inactivo') ───────────────────────
// Solo el médico responsable de su expediente puede verlos
router.get('/pacientes-baja', authenticateToken, async (req, res) => {
  if (req.user.tipo !== 'medico') {
    return res.status(403).json({ error: 'Solo médicos pueden acceder' });
  }

  try {
    const result = await req.pool.query(
      `SELECT p.id, p.nombre_completo, p.estatus,
              p.fecha_nacimiento, p.genero, p.telefono, p.email,
              p.direccion, p.curp,
              p.contacto_emergencia_nombre, p.contacto_emergencia_telefono,
              e.id AS id_expediente,
              e.alergias, e.antecedentes_patologicos,
              e.antecedentes_familiares, e.notas_adicionales,
              e.fecha_actualizacion
       FROM Pacientes p
       JOIN Expedientes_clinicos e ON e.id_paciente = p.id
       WHERE p.estatus = 'inactivo'
         AND e.id_medico_responsable = $1
       ORDER BY p.nombre_completo ASC`,
      [req.user.id]
    );
    res.json(result.rows);
  } catch (error) {
    console.error('Error obteniendo pacientes de baja:', error);
    res.status(500).json({ error: 'Error al obtener pacientes dados de baja' });
  }
});

// ─── GET datos completos de un paciente de baja (para mostrar expediente) ─────
router.get('/paciente/:id_paciente', authenticateToken, async (req, res) => {
  if (req.user.tipo !== 'medico') {
    return res.status(403).json({ error: 'Solo médicos pueden acceder' });
  }

  const { id_paciente } = req.params;

  try {
    const result = await req.pool.query(
      `SELECT p.id, p.nombre_completo, p.estatus,
              p.fecha_nacimiento, p.genero, p.telefono, p.email,
              p.direccion, p.curp,
              p.contacto_emergencia_nombre, p.contacto_emergencia_telefono,
              e.id AS id_expediente,
              e.alergias, e.antecedentes_patologicos,
              e.antecedentes_familiares, e.notas_adicionales,
              e.fecha_creacion, e.fecha_actualizacion,
              e.usuario_actualizacion
       FROM Pacientes p
       JOIN Expedientes_clinicos e ON e.id_paciente = p.id
       WHERE p.id = $1
         AND e.id_medico_responsable = $2`,
      [id_paciente, req.user.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Paciente no encontrado o sin acceso' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error obteniendo paciente:', error);
    res.status(500).json({ error: 'Error al obtener datos del paciente' });
  }
});

// ─── DELETE cerrar expediente: elimina expediente y paciente en cascada ────────
// La BD ya tiene ON DELETE CASCADE en todas las FK de Pacientes,
// así que eliminar el paciente elimina automáticamente:
//   Expedientes_clinicos, Citas, Recetas_medicas, Detalle_Receta,
//   Transacciones_pago, Historial_Medico_Paciente,
//   Historial_Expedientes, Notificaciones
router.delete('/cerrar/:id_paciente', authenticateToken, async (req, res) => {
  if (req.user.tipo !== 'medico') {
    return res.status(403).json({ error: 'Solo médicos pueden cerrar expedientes' });
  }

  const { id_paciente } = req.params;

  try {
    // Verificar que el médico tiene acceso a este paciente
    const check = await req.pool.query(
      `SELECT e.id FROM Expedientes_clinicos e
       WHERE e.id_paciente = $1 AND e.id_medico_responsable = $2`,
      [id_paciente, req.user.id]
    );

    if (check.rows.length === 0) {
      return res.status(403).json({ error: 'No tienes acceso a este expediente' });
    }

    // Guardar nombre del paciente para la respuesta (antes de eliminarlo)
    const infoP = await req.pool.query(
      'SELECT nombre_completo FROM Pacientes WHERE id = $1',
      [id_paciente]
    );
    const nombre = infoP.rows[0]?.nombre_completo || 'Paciente';

    // Eliminar el paciente — el CASCADE en la BD borra todo lo relacionado
    await req.pool.query(
      'DELETE FROM Pacientes WHERE id = $1',
      [id_paciente]
    );

    res.json({
      message: `Expediente de ${nombre} cerrado y eliminado correctamente`
    });
  } catch (error) {
    console.error('Error cerrando expediente:', error);
    res.status(500).json({ error: 'Error al cerrar el expediente' });
  }
});

module.exports = router;
