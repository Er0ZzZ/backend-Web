import express from 'express';
import cors from 'cors';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { PrismaClient } from '@prisma/client'; // Acceder a base de datos

const prisma = new PrismaClient();
const app = express();

app.use(cors());
app.use(express.json()); // Permite recibir JSON en el body

// Clave secreta (Idealmente mover a archivo .env)
const JWT_SECRET = 'ignacio_araya';

// ==========================================
// 1. ENDPOINTS DE AUTENTICACIÓN 
// ==========================================

// REGISTRO
app.post('/auth/registro', async (req, res) => {
    try {
        const { rut, nombre, apellido, email, password, ubicacion, nacionalidad, rol } = req.body;

        // Validación básica 
        if (!rut || !email || !password) {
            return res.status(400).json({ error: 'RUT, email y password son obligatorios' });
        }

        // Verificar si el usuario ya existe
        const usuarioExistente = await prisma.usuario.findFirst({
            where: {
                OR: [{ rut: rut }, { correo: email }]
            }
        });

        if (usuarioExistente) {
            return res.status(409).json({ error: 'El usuario con ese RUT o email ya existe' });
        }

        // Hashear la contraseña con bcrypt 
        const saltRounds = 10;
        const passwordHash = await bcrypt.hash(password, saltRounds);

        // Crear y guardar el nuevo usuario
        const nuevoUsuario = await prisma.usuario.create({
            data: {
                rut,
                nombre_completo: `${nombre} ${apellido}`,
                correo: email,
                password_hash: passwordHash,
                region: ubicacion, // Mapeamos ubicacion a region
                rol: rol === 'admin' ? 'ADMIN' : 'CIUDADANO' 
            }
        });

        res.status(201).json({ mensaje: 'Usuario registrado con éxito', id: nuevoUsuario.id });
    } catch (error) {
        res.status(500).json({ error: 'Error en el servidor al registrar' });
    }
});

// LOGIN 
app.post('/auth/login', async (req, res) => {
    try {
        const { rut, password } = req.body;

        // Buscar al usuario
        const usuario = await prisma.usuario.findUnique({
            where: { rut: rut }
        });

        if (!usuario) {
            return res.status(401).json({ error: 'Credenciales inválidas' });
        }

        // Comparar contraseñas 
        const passwordValida = await bcrypt.compare(password, usuario.password_hash);
        if (!passwordValida) {
            return res.status(401).json({ error: 'Credenciales inválidas' });
        }

        // Generar JWT - Solo guardamos el ID y el ROL en el payload
        const payload = {
            id: usuario.id,
            rol: usuario.rol
        };

        const token = jwt.sign(payload, JWT_SECRET, { expiresIn: '2h' });

        res.status(200).json({
            mensaje: 'Inicio de sesión exitoso',
            token: token,
            rol: usuario.rol
        });
    } catch (error) {
        res.status(500).json({ error: 'Error en el servidor al iniciar sesión' });
    }
});

// ==========================================
// 2. MIDDLEWARES DE PROTECCIÓN
// ==========================================

// Middleware para verificar el token en cualquier ruta protegida
const verificarToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(403).json({ error: 'Token no proporcionado o formato incorrecto' });
    }

    const token = authHeader.split(' ')[1];

    try {
        const decoded = jwt.verify(token, JWT_SECRET);
        req.usuario = decoded; 
        next(); 
    } catch (error) {
        return res.status(401).json({ error: 'Token inválido o expirado' });
    }
};

// Middleware para verificar roles
const esAdmin = (req, res, next) => {
    if (req.usuario.rol !== 'ADMIN') {
        return res.status(403).json({ error: 'Acceso denegado: requiere permisos de administrador' });
    }
    next();
};

// ==========================================
// 3. RUTAS DE PRUEBA PROTEGIDAS
// ==========================================

// Ruta que cualquier usuario logueado puede ver
app.get('/api/tramites', verificarToken, async(req, res) => {
    try {
      const { folio, tipo_licencia } = req.body;
      const nuevoTramite = await prisma.tramite.create({
        data: { 
          folio, 
          usuario_id: req.usuario.id, // Usamos el ID seguro que viene del Token
          tipo_licencia 
        }
      });
      res.status(201).json({ mensaje: "Trámite ingresado con éxito", tramite: nuevoTramite });
  } catch (error) {
      res.status(400).json({ error: "Error al crear el trámite." });
  }
});

// Aplicamos verificarToken y esAdmin: Solo los admins pueden ver TODOS los trámites
app.get('/api/tramites', verificarToken, esAdmin, async (req, res) => {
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
  console.log(`Servidor de autenticación corriendo en http://localhost:${PORT}`);
});