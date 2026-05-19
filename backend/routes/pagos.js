const express = require('express');
const { authenticateToken } = require('./auth');
const router = express.Router();

// Obtener pagos del paciente
router.get('/', authenticateToken, async (req, res) => {
  try {
    const result = await req.pool.query(
      `SELECT t.*, c.fecha_cita, m.nombre_completo as medico
       FROM Transacciones_pago t
       JOIN Citas c ON t.id_cita = c.id
       JOIN Medicos m ON c.id_medico = m.id
       WHERE t.id_paciente = $1
       ORDER BY t.fecha_pago DESC`,
      [req.user.id]
    );

    res.json(result.rows);
  } catch (error) {
    console.error('Error obteniendo pagos:', error);
    res.status(500).json({ error: 'Error al obtener pagos' });
  }
});

// Crear pago
router.post('/', authenticateToken, async (req, res) => {
  const { id_cita, monto, metodo_pago, referencia } = req.body;

  try {
    // Verificar que la cita pertenece al paciente
    const citaCheck = await req.pool.query(
      'SELECT id FROM Citas WHERE id = $1 AND id_paciente = $2',
      [id_cita, req.user.id]
    );

    if (citaCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Cita no encontrada' });
    }

    const result = await req.pool.query(
      `INSERT INTO Transacciones_pago (id_cita, monto, metodo_pago, referencia, estatus, id_paciente)
       VALUES ($1, $2, $3, $4, 'completado', $5)
       RETURNING *`,
      [id_cita, monto, metodo_pago, referencia, req.user.id]
    );

    // Actualizar estatus de la cita a confirmada
    await req.pool.query(
      `UPDATE Citas SET estatus = 'confirmada' WHERE id = $1`,
      [id_cita]
    );

    // Crear notificación
    await req.pool.query(
      `INSERT INTO Notificaciones (id_paciente, titulo, mensaje, tipo)
       VALUES ($1, $2, $3, $4)`,
      [req.user.id, 'Pago realizado', `Tu pago de $${monto} ha sido procesado exitosamente`, 'pago']
    );

    res.status(201).json({
      message: 'Pago realizado exitosamente',
      pago: result.rows[0]
    });
  } catch (error) {
    console.error('Error creando pago:', error);
    res.status(500).json({ error: 'Error al procesar el pago' });
  }
});

// Obtener pago por ID de cita
router.get('/cita/:id_cita', authenticateToken, async (req, res) => {
  const { id_cita } = req.params;

  try {
    const result = await req.pool.query(
      `SELECT * FROM Transacciones_pago 
       WHERE id_cita = $1 AND id_paciente = $2`,
      [id_cita, req.user.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Pago no encontrado' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error obteniendo pago:', error);
    res.status(500).json({ error: 'Error al obtener pago' });
  }
});

module.exports = router;