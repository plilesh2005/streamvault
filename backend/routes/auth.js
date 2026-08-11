import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

const router = Router();

router.post("/login", async (req, res) => {
  const { username, password } = req.body;
  const ok =
    username === process.env.APP_USERNAME &&
    (await bcrypt.compare(password, process.env.APP_PASSWORD_HASH));

  if (!ok) return res.status(401).json({ error: "Wrong username or password" });

  const token = jwt.sign({ username }, process.env.JWT_SECRET, { expiresIn: "30d" });
  res.json({ token });
});

export default router;
