---
name: cozy-ui-system
description: Sistema de diseño "cozy" (cálido, suave, acogedor) para apps de productividad. Usar al crear o modificar cualquier UI de Cozy Pomodoro.
---

## Paleta (CSS variables en :root, con variante oscura vía prefers-color-scheme)
- Fondo crema: #F7EEDF · superficie: #FFF9F0 · texto cacao: #4A3B32 · texto suave: #8A7565
- Enfoque: terracota #D9805F · Descanso corto: salvia #8FA98B · Descanso largo: azul polvo #8C9DB5
- Modo oscuro: fondo #2B2420, superficie #382F29, texto #F1E6D8 (cálido, nunca negro puro ni gris frío)

## Forma y sensación
- Radios grandes (20–32px), sombras suaves y difusas con tinte cálido, sin bordes duros.
- Textura sutil de grano (SVG noise inline, opacidad ≤ 4%).
- Anillo de progreso circular con trazo redondeado como elemento central.
- Cambio de fase = transición suave de color del fondo y del anillo (600–800ms ease).

## Tipografía
- Títulos y dígitos: Fraunces (serif suave). Cuerpo: Nunito. Empaquetar con @fontsource, sin CDN (debe funcionar offline).
- Dígitos del timer con font-variant-numeric: tabular-nums.

## Movimiento y accesibilidad
- Animaciones lentas y discretas (respiración suave del anillo). Respetar prefers-reduced-motion.
- Contraste AA mínimo. Botones ≥ 44px. Foco visible. Todo operable con teclado.
- Textos amables y cortos en español ("Hora de enfocarse", "Respira un poco").
