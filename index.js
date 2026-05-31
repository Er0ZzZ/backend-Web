import express from 'express';
import cors from 'cors';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const app = express();

app.use(cors());
app.use(express.json());

// ==========================================
// ENDPOINTS CRUD PARA TRÁMITES MUNICIPALES
// ==========================================

// 1. CREATE (POST) - Ingresar un nuevo trámite
app.post('/api/tramites', async (req, res) => {
  try {
    const { folio, usuario_id, tipo_licencia } = req.body;
    const nuevoTramite = await prisma.tramite.create({
      data: { folio, usuario_id, tipo_licencia }
    });
    res.status(201).json({ mensaje: "Trámite ingresado con éxito", tramite: nuevoTramite });
  } catch (error) {
    res.status(400).json({ error: "Error al crear el trámite." });
  }
});

// 2. READ (GET) - Obtener todos los trámites
app.get('/api/tramites', async (req, res) => {
  try {
    const tramites = await prisma.tramite.findMany({ include: { usuario: true } });
    res.status(200).json(tramites);
  } catch (error) {
    res.status(500).json({ error: "Error al obtener los trámites" });
  }
});

// 3. UPDATE (PUT) - Actualizar el estado o cita
app.put('/api/tramites/:id', async (req, res) => {
  try {
    const { estado_tramite, fecha_cita, hora_cita } = req.body;
    const tramiteActualizado = await prisma.tramite.update({
      where: { id: parseInt(req.params.id) },
      data: {
        estado_tramite,
        fecha_cita: fecha_cita ? new Date(fecha_cita) : undefined,
        hora_cita: hora_cita ? new Date(`1970-01-01T${hora_cita}Z`) : undefined
      }
    });
    res.status(200).json({ mensaje: "Trámite actualizado", tramite: tramiteActualizado });
  } catch (error) {
    res.status(404).json({ error: "Trámite no encontrado" });
  }
});

// 4. DELETE - Cancelar un trámite
app.delete('/api/tramites/:id', async (req, res) => {
  try {
    await prisma.tramite.delete({ where: { id: parseInt(req.params.id) } });
    res.status(200).json({ mensaje: "Trámite eliminado" });
  } catch (error) {
    res.status(404).json({ error: "El trámite no existe" });
  }
});

// ==========================================
// INICIALIZACIÓN DEL SERVIDOR
// ==========================================
const PORT = 3000;
app.listen(PORT, () => {
  console.log(`Motor backend operativo en el puerto ${PORT}`);
});