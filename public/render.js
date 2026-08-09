/* global window */
"use strict";

/**
 * Mob render helpers
 * API:
 *   Render.drawMob(ctx, mob, x, y, r)
 *   Render.drawHpBar(ctx, x, y, r, hp, maxHp)
 *
 * `mob` should include `vx`/`vy` when available; the renderer will use the
 * speed to proportionaly accelerate animations (ants bobbing, beetle
 * legs, etc.).
 *
 * Coordinates passed in are SCREEN coords (already camera-adjusted).
 * r is the "base radius" you used before (MOB_RADIUS).
 */

(function () {
    const TAU = Math.PI * 2;

    function withTransform(ctx, x, y, scale, fn) {
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(scale, scale);
        fn();
        ctx.restore();
    }

    function drawPolygon(
        ctx,
        x,
        y,
        sides,
        radius,
        angle,
        widthStretch,
        heightStretch
    ) {
        const step = (2 * Math.PI) / sides; // Step between each vertex in the polygon
        ctx.beginPath();

        // Loop through each vertex and plot it
        for (let i = 0; i < sides; i++) {
            const currentAngle = angle + i * step; // Rotate the angle for each vertex
            const vex = x + Math.cos(currentAngle) * radius * widthStretch; // Adjust x based on width stretch
            const vey = y + Math.sin(currentAngle) * radius * heightStretch; // Adjust y based on height stretch
            if (i === 0) {
                ctx.moveTo(vex, vey); // Move to the first vertex
            } else {
                ctx.lineTo(vex, vey); // Draw lines to the next vertex
            }
        }
        ctx.closePath();
    }

    function clamp(v, a, b) {
        return Math.max(a, Math.min(b, v));
    }

    function nowSec() {
        return (typeof performance !== "undefined" ? performance.now() : Date.now()) / 1000;
    }

    // when a mob moves faster its local animation clock will tick more quickly.
    // this constant is multiplied by the speed (px/sec) to get a simple
    // frequency multiplier.  0.005 gives about a 75–100% boost at typical
    // mob speeds (140‑170) without getting ridiculous.  tweak as needed.
    const ANIM_SPEED_SCALE = 0.009;

    function blendHex(color1, color2, percent) {
        // Clamp percent between 0 and 1
        percent = Math.max(0, Math.min(1, percent));

        // Remove #
        color1 = color1.replace("#", "");
        color2 = color2.replace("#", "");

        // Convert to RGB
        const r1 = parseInt(color1.substring(0, 2), 16);
        const g1 = parseInt(color1.substring(2, 4), 16);
        const b1 = parseInt(color1.substring(4, 6), 16);

        const r2 = parseInt(color2.substring(0, 2), 16);
        const g2 = parseInt(color2.substring(2, 4), 16);
        const b2 = parseInt(color2.substring(4, 6), 16);

        // Blend
        const r = Math.round(r1 + (r2 - r1) * percent);
        const g = Math.round(g1 + (g2 - g1) * percent);
        const b = Math.round(b1 + (b2 - b1) * percent);

        // Convert back to hex
        const toHex = (c) => c.toString(16).padStart(2, "0");

        return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
    }

    const FLASH_RED = "#ff0000";
    const DEATH_WHITE = "#ffffff";

    let _flashA = 0; // damage flash, 0..1
    let _deathA = 0; // death fade color, 0..1

    function F(hex) {
        let out = hex;

        // damage flash
        if (_flashA > 0) {
            out = blendHex(out, FLASH_RED, _flashA);
        }

        // death animation color fade
        if (_deathA > 0) {
            out = blendHex(blendHex(out, DEATH_WHITE, _deathA), FLASH_RED, 1);
        }

        return out;
    }

    function FB(a, b, p) {
        return F(blendHex(a, b, p));
    }

    function computeDamageFlash(id, hp) {
        const t = nowSec();

        if (id != null) {
            const prevHp = lastHpById.get(id);

            if (prevHp != null && hp != null && hp < prevHp) {
                flashEndById.set(id, t + FLASH_DURATION);
            }

            if (hp != null) {
                lastHpById.set(id, hp);
            }
        }

        let flashAlpha = 0;

        if (id != null) {
            const end = flashEndById.get(id) || 0;
            const left = end - t;

            if (left > 0) {
                const k = clamp(left / FLASH_DURATION, 0, 1);
                flashAlpha = k * FLASH_STRENGTH;
            } else if (end !== 0) {
                flashEndById.delete(id);
            }
        }

        return flashAlpha;
    }

    //most colors used from floof source code
    const colors = {
        mecha: "#999999",
        antGray: "#555555",
        darkGray: "#333333",
        silverfish: "#716a6e",
        account: "#7EEF6D",
        absorb: "#895adc",
        skillTree: "#dc5a5a",
        inventory: "#5a9edb",
        settings: "#C8C8C8",
        crafting: "#DB9D5A",
        mobGallery: "#DBD64A",
        team1: "#00B2E1",
        team2: "#F14E54",
        white: "#FFFFFF",
        peach: "#FFF0B7",
        cumWhite: "#ffffC9",
        black: "#000000",
        rosePink: "#FC93C5",
        irisPurple: "#CD75DE",
        pollenGold: "#FEE86B",
        peaGreen: "#8CC05B",
        sandGold: "#DDC758",
        grapePurple: "#C973D8",
        leafGreen: "#3AB54A",
        uraniumLime: "#66BB2A",
        honeyGold: "#F5D230",
        hornet: "#FED263",
        lightningTeal: "#00FFFF",
        rockGray: "#7B727C",
        stingerBlack: "#222222",
        lighterBlack: "#353535",
        cactusGreen: "#39C660",
        cactusLightGreen: "#75D68F",
        bubbleGrey: "#B8B8B8",
        playerYellow: "#FFE763",
        scorpionBrown: "#C69A2D",
        diepBlue: "#00BEFF",
        diepSquare: "#ffe46b",
        diepTriangle: "#fc7676",
        diepPentagon: "#768cfc",
        ladybugRed: "#EB4034",
        evilLadybugRed: "#962921",
        shinyLadybugGold: "#ebeb34",
        hellMobColor: "#AA1C1D",
        beeYellow: "#FFE763",
        pincer: "#2a2a2a",
        antHole: "#A8711E",
        ants: "#555555",
        fireAnt: "#a82a01",
        termite: "#d3a35b",
        wasp: "#9f4627",
        waspDark: "#34221c",
        jellyfish: "#EFEFEF",
        spider: "#4f412e",
        darkGreen: "#118240",
        beetlePurple: "#915db0",
        roach: "#9D4F23",
        roachHead: "#6C3419",
        fireFlyLight: "#EFDECC",
        sand: "#E1C85D",
        jelly: "#D5B5D3",
        orange: "#F1BC48",
        starfish: "#d14f4d",
        book: "#c28043",
        bookSpine: "#c28043",
        shrubGreen: "#0b7240",
        crabBodyOrange: "#dc704b",
        crabLimbBrown: "#4d2621",
        fleshPillarPink: "#994444",
        fleshPillarTendril: "#aa7777",
        mayfly: "#cd7747",
        mayflyHead: "#662e0f",
        barrelYellow: "#ffd900",
    }

    function polygonPath(ctx, sides, radius, angle, widthStretch, heightStretch) {
        for (let i = 0; i < sides; i++) {
            const currentAngle = angle + i * (TAU / sides);
            const vex = Math.cos(currentAngle) * radius * widthStretch;
            const vey = Math.sin(currentAngle) * radius * heightStretch;
            ctx.lineTo(vex, vey);
        }
    }

    function drawPolygonPath(ctx, sides, radius, angle = 0, widthStretch = 1, heightStretch = 1) {
        if (sides < 3) return;

        ctx.beginPath();

        for (let i = 0; i < sides; i++) {
            const currentAngle = angle + i * (TAU / sides);
            const vex = Math.cos(currentAngle) * radius * widthStretch;
            const vey = Math.sin(currentAngle) * radius * heightStretch;

            if (i === 0) {
                ctx.moveTo(vex, vey);
            } else {
                ctx.lineTo(vex, vey);
            }
        }

        ctx.closePath();
    }

    function drawBumpyPolygon(ctx, x, y, sides, radius) {
        const bumpAmount = radius * 0.35;

        const verts = [];

        for (let i = 0; i < sides; i++) {
            const a = (i / sides) * Math.PI * 2 - Math.PI / 2;

            verts.push({
                x: x + Math.cos(a) * radius,
                y: y + Math.sin(a) * radius
            });
        }

        ctx.beginPath();

        for (let i = 0; i < sides; i++) {
            const p1 = verts[i];
            const p2 = verts[(i + 1) % sides];

            const mx = (p1.x + p2.x) / 2;
            const my = (p1.y + p2.y) / 2;

            // outward normal
            let nx = mx - x;
            let ny = my - y;

            const len = Math.hypot(nx, ny);
            nx /= len;
            ny /= len;

            const cx = mx + nx * bumpAmount;
            const cy = my + ny * bumpAmount;

            if (i === 0) {
                ctx.moveTo(p1.x, p1.y);
            }

            ctx.quadraticCurveTo(cx, cy, p2.x, p2.y);
        }

        ctx.closePath();
    }

    // ---- Damage flash tracking ----
    const lastHpById = new Map();     // id -> last known hp
    const flashEndById = new Map();   // id -> time (sec) when flash ends

    const FLASH_DURATION = 0.12;      // seconds
    const FLASH_STRENGTH = 0.85;      // 0..1 alpha cap

    function drawPlayerFlower(ctx, x, y, r, p) {
        const isSelf = !!p?.isSelf;

        // Only YOUR flower flashes when damaged.
        const damageFlash =
            isSelf
                ? computeDamageFlash(`player:${p?.id ?? "self"}`, p?.hp)
                : 0;

        const isDamaged = damageFlash > 0.01;
        const isModeFrown = isSelf && (p?.offensiveMode || p?.defensiveMode);

        withTransform(ctx, x, y, r, () => {
            // body
            ctx.lineCap = "round";
            ctx.lineJoin = "round";

            const bodyColor = F(colors.playerYellow);
            const bodyStroke = FB(colors.playerYellow, "#000000", 0.15);

            ctx.lineWidth = 0.14;
            ctx.strokeStyle = bodyStroke;
            ctx.fillStyle = bodyColor;

            ctx.beginPath();
            ctx.arc(0, 0, 1, 0, TAU);
            ctx.fill();
            ctx.stroke();

            if (p?.hasAntennae) {
                ctx.save();
                ctx.rotate(-Math.PI / 2);
                ctx.scale(1.25, 1.25);
                ctx.translate(-.25, 0);
                ctx.lineWidth = .05;
                ctx.fillStyle = ctx.strokeStyle = F(colors.stingerBlack);
                ctx.beginPath();
                // upper curve
                ctx.moveTo(0.85, 0.16);
                ctx.quadraticCurveTo(1.36, 0.18, 1.68, 0.49);
                ctx.quadraticCurveTo(1.26, 0.30, 0.85, 0.16);
                // lower curve (mirrored)
                ctx.moveTo(0.85, -0.16);
                ctx.quadraticCurveTo(1.36, -0.18, 1.68, -0.49);
                ctx.quadraticCurveTo(1.26, -0.30, 0.85, -0.16);
                ctx.fill();
                ctx.stroke();
                ctx.restore();
            }

            // mouth
            ctx.lineCap = "butt";
            ctx.lineJoin = "miter";
            ctx.lineWidth = 0.07;
            ctx.strokeStyle = F(colors.darkGray);
            ctx.fillStyle = F(colors.darkGray);

            ctx.beginPath();

            if (isModeFrown || isDamaged) {
                // frown
                ctx.moveTo(-0.25, 0.52);
                ctx.quadraticCurveTo(0, 0.38, 0.25, 0.52);
            } else {
                // smile
                ctx.moveTo(-0.25, 0.48);
                ctx.quadraticCurveTo(0, 0.68, 0.25, 0.48);
            }

            ctx.stroke();

            // eyes
            ctx.lineCap = "round";
            ctx.lineJoin = "round";

            const lookAngle = Number.isFinite(p?.lookAngle) ? p.lookAngle : 0;
            const lookX = Math.cos(lookAngle);
            const lookY = Math.sin(lookAngle);

            const pupilMove = 0.055;

            function drawEye(ex, ey) {
                ctx.save();

                ctx.strokeStyle = F(colors.darkGray);
                ctx.fillStyle = F(colors.darkGray);

                ctx.beginPath();
                ctx.ellipse(ex, ey, 0.125, 0.25, 0, 0, TAU);
                ctx.stroke();
                ctx.fill();
                ctx.clip();

                ctx.fillStyle = F(colors.white);
                ctx.beginPath();
                ctx.arc(
                    ex + lookX * pupilMove,
                    ey + lookY * pupilMove,
                    0.12,
                    0,
                    TAU
                );
                ctx.fill();

                ctx.restore();
            }

            drawEye(-0.315, -0.2);
            drawEye(0.315, -0.2);

            if (isModeFrown) {
                ctx.fillStyle = F(colors.playerYellow);
            }
        });
    }

    function drawDummyFlower(ctx, x, y, angle) {
        const isModeFrown = isSelf && (p?.offensiveMode || p?.defensiveMode);

        withTransform(ctx, x, y, r, () => {
            // body
            ctx.lineCap = "round";
            ctx.lineJoin = "round";

            const bodyColor = F(colors.playerYellow);
            const bodyStroke = FB(colors.playerYellow, "#000000", 0.15);

            ctx.lineWidth = 0.14;
            ctx.strokeStyle = bodyStroke;
            ctx.fillStyle = bodyColor;

            ctx.beginPath();
            ctx.arc(0, 0, 1, 0, TAU);
            ctx.fill();
            ctx.stroke();

            if (p?.hasAntennae) {
                ctx.save();
                ctx.rotate(-Math.PI / 2);
                ctx.scale(1.25, 1.25);
                ctx.translate(-.25, 0);
                ctx.lineWidth = .05;
                ctx.fillStyle = ctx.strokeStyle = F(colors.stingerBlack);
                ctx.beginPath();
                // upper curve
                ctx.moveTo(0.85, 0.16);
                ctx.quadraticCurveTo(1.36, 0.18, 1.68, 0.49);
                ctx.quadraticCurveTo(1.26, 0.30, 0.85, 0.16);
                // lower curve (mirrored)
                ctx.moveTo(0.85, -0.16);
                ctx.quadraticCurveTo(1.36, -0.18, 1.68, -0.49);
                ctx.quadraticCurveTo(1.26, -0.30, 0.85, -0.16);
                ctx.fill();
                ctx.stroke();
                ctx.restore();
            }

            // mouth
            ctx.lineCap = "butt";
            ctx.lineJoin = "miter";
            ctx.lineWidth = 0.07;
            ctx.strokeStyle = F(colors.darkGray);
            ctx.fillStyle = F(colors.darkGray);

            ctx.beginPath();

            if (isModeFrown || isDamaged) {
                // frown
                ctx.moveTo(-0.25, 0.52);
                ctx.quadraticCurveTo(0, 0.38, 0.25, 0.52);
            } else {
                // smile
                ctx.moveTo(-0.25, 0.48);
                ctx.quadraticCurveTo(0, 0.68, 0.25, 0.48);
            }

            ctx.stroke();

            // eyes
            ctx.lineCap = "round";
            ctx.lineJoin = "round";

            const lookAngle = Number.isFinite(p?.lookAngle) ? p.lookAngle : 0;
            const lookX = Math.cos(lookAngle);
            const lookY = Math.sin(lookAngle);

            const pupilMove = 0.055;

            function drawEye(ex, ey) {
                ctx.save();

                ctx.strokeStyle = F(colors.darkGray);
                ctx.fillStyle = F(colors.darkGray);

                ctx.beginPath();
                ctx.ellipse(ex, ey, 0.125, 0.25, 0, 0, TAU);
                ctx.stroke();
                ctx.fill();
                ctx.clip();

                ctx.fillStyle = F(colors.white);
                ctx.beginPath();
                ctx.arc(
                    ex + lookX * pupilMove,
                    ey + lookY * pupilMove,
                    0.12,
                    0,
                    TAU
                );
                ctx.fill();

                ctx.restore();
            }

            drawEye(-0.315, -0.2);
            drawEye(0.315, -0.2);

            if (isModeFrown) {
                ctx.fillStyle = F(colors.playerYellow);
            }
        });
    }

    function drawBabyAnt(ctx, x, y, r, t) {
        const s = r;
        const anim = Math.sin(t * 8) * 0.05;

        withTransform(ctx, x, y, s, () => {
            ctx.lineWidth = 0.375;

            ctx.strokeStyle = F(colors.darkGray);
            ctx.beginPath();
            ctx.moveTo(-.1, 0.55);
            ctx.lineTo(1.25, 0.25 + anim);
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(-.1, -0.55);
            ctx.lineTo(1.25, -0.25 - anim);
            ctx.stroke();

            ctx.strokeStyle = FB(colors.ants, "#000000", 0.15);
            ctx.fillStyle = F(colors.ants);

            ctx.beginPath();
            ctx.arc(0, 0, 0.8, 0, TAU);
            ctx.fill();
            ctx.stroke();

            ctx.save();
            ctx.scale(0.7, 0.7);
            ctx.translate(0.5, 0);

            ctx.fillStyle = F(colors.darkGray);
            ctx.strokeStyle = F(colors.darkGray);
            ctx.beginPath();
            ctx.moveTo(-.1, 0.55);
            ctx.lineTo(1.5, 1.3);
            ctx.quadraticCurveTo(0.6, 0.3, -.1, 0.55);
            ctx.fill();
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(-.1, -0.55);
            ctx.lineTo(1.5, -1.3);
            ctx.quadraticCurveTo(0.6, -0.3, -.1, -0.55);
            ctx.fill();
            ctx.stroke();

            ctx.restore();
        });
    }

    function drawEgg(ctx, x, y, r, color) {
        withTransform(ctx, x, y, r, () => {
            ctx.lineWidth = 0.275;

            ctx.strokeStyle = FB(color, "#000000", 0.15);
            ctx.fillStyle = F(color);

            ctx.beginPath();
            ctx.arc(0, 0, 1, 0, TAU);
            ctx.fill();
            ctx.stroke();
        });
    }

    function drawWorkerAnt(ctx, x, y, r, t) {
        const s = r;
        const anim = Math.sin(t * 8) * 0.05;

        withTransform(ctx, x, y, s, () => {
            ctx.lineWidth = 0.375;

            ctx.strokeStyle = F(colors.darkGray);
            ctx.beginPath();
            ctx.moveTo(0.4, 0.55);
            ctx.lineTo(1.75, 0.25 + anim);
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(0.4, -0.55);
            ctx.lineTo(1.75, -0.25 - anim);
            ctx.stroke();

            ctx.strokeStyle = FB(colors.ants, "#000000", 0.15);
            ctx.fillStyle = F(colors.ants);

            ctx.beginPath();
            ctx.arc(-0.45, 0, 0.57, 0, TAU);
            ctx.fill();
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(0.5, 0, 0.8, 0, TAU);
            ctx.fill();
            ctx.stroke();

            ctx.save();
            ctx.scale(0.7, 0.7);
            ctx.translate(0.5, 0);

            ctx.fillStyle = F(colors.darkGray);
            ctx.strokeStyle = F(colors.darkGray);
            ctx.beginPath();
            ctx.moveTo(0.4, 0.55);
            ctx.lineTo(2, 1.3);
            ctx.quadraticCurveTo(1.1, 0.3, 0.4, 0.55);
            ctx.fill();
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(0.4, -0.55);
            ctx.lineTo(2, -1.3);
            ctx.quadraticCurveTo(1.1, -0.3, 0.4, -0.55);
            ctx.fill();
            ctx.stroke();

            ctx.restore();
        });
    }

    function drawGuardAnt(ctx, x, y, r, t, faction) {
        const s = r;
        const anim = Math.sin(t * 8) * 0.05;
        const wing = Math.sin(t * 12) * 0.077;
        const color =
            faction === 1 || faction === "PLAYER" || faction === "player"
                ? colors.playerYellow
                : colors.antGray;

        withTransform(ctx, x, y, s, () => {
            ctx.lineWidth = 0.375;

            ctx.strokeStyle = F(colors.darkGray);
            ctx.beginPath();
            ctx.moveTo(0.4, 0.55);
            ctx.lineTo(1.75, 0.25 + anim);
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(0.4, -0.55);
            ctx.lineTo(1.75, -0.25 - anim);
            ctx.stroke();

            ctx.strokeStyle = FB(color, "#000000", 0.15);
            ctx.fillStyle = F(color);

            ctx.beginPath();
            ctx.arc(-0.45, 0, 0.57, 0, TAU);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = F("#9999ff");
            ctx.globalAlpha = 0.6;
            ctx.save();
            ctx.rotate(wing - 0.2);
            ctx.translate(0, 0.3);

            ctx.beginPath();
            ctx.ellipse(-0.92 / 2, 0, 0.92, 0.4125, 0, 0, TAU);
            ctx.fill();
            ctx.restore();

            ctx.save();
            ctx.rotate(-wing + 0.2);
            ctx.translate(0, -0.3);
            ctx.beginPath();
            ctx.ellipse(-0.92 / 2, 0, 0.92, 0.4125, 0, 0, TAU);
            ctx.fill();
            ctx.restore();

            ctx.fillStyle = F(color);
            ctx.globalAlpha = 1;
            ctx.beginPath();
            ctx.arc(0.5, 0, 0.8, 0, TAU);
            ctx.fill();
            ctx.stroke();

            ctx.save();
            ctx.scale(0.7, 0.7);
            ctx.translate(0.5, 0);

            ctx.fillStyle = F(colors.darkGray);
            ctx.strokeStyle = F(colors.darkGray);
            ctx.beginPath();
            ctx.moveTo(0.4, 0.55);
            ctx.lineTo(2, 1.3);
            ctx.quadraticCurveTo(1.1, 0.3, 0.4, 0.55);
            ctx.fill();
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(0.4, -0.55);
            ctx.lineTo(2, -1.3);
            ctx.quadraticCurveTo(1.1, -0.3, 0.4, -0.55);
            ctx.fill();
            ctx.stroke();

            ctx.restore();
        });
    }

    function drawDandysWorld(ctx, x, y, r) {
        const s = r;
        withTransform(ctx, x, y, s, () => {
            ctx.lineWidth = 0.1;
            ctx.strokeStyle = FB(colors.white, "#000000", 0.15);
            ctx.fillStyle = F(colors.white);
            ctx.beginPath();
            ctx.arc(0, 0, 1, 0, TAU);
            ctx.fill();
            ctx.stroke();
        });
    }
    function drawMechaTermite(ctx, x, y, r, t) {
        const s = r;
        const anim = Math.sin(t * 8) * 0.05;

        withTransform(ctx, x, y, s, () => {
            ctx.lineWidth = 0.375;

            ctx.strokeStyle = F(colors.darkGray);
            ctx.beginPath();
            ctx.moveTo(0.4, 0.55);
            ctx.lineTo(1.7, 0.45 + anim / 2);
            ctx.lineTo(1.9, 0.25 + anim);
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(0.4, -0.55);
            ctx.lineTo(1.7, -0.45 - anim / 2);
            ctx.lineTo(1.9, -0.25 - anim);
            ctx.stroke();

            ctx.strokeStyle = FB(colors.mecha, "#000000", 0.15);
            ctx.fillStyle = F(colors.mecha);

            ctx.beginPath();
            ctx.arc(-0.45, 0, 0.57, 0, TAU);
            ctx.fill();
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(0.5, 0, 0.8, 0, TAU);
            ctx.fill();
            ctx.stroke();

            ctx.save();
            ctx.scale(0.7, 0.7);
            ctx.translate(0.5, 0);

            ctx.fillStyle = F(colors.darkGray);
            ctx.strokeStyle = F(colors.darkGray);
            ctx.beginPath();
            ctx.moveTo(0.4, 0.55);
            ctx.lineTo(2, 1.3);
            ctx.quadraticCurveTo(1.1, 0.3, 0.4, 0.55);
            ctx.fill();
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(0.4, -0.55);
            ctx.lineTo(2, -1.3);
            ctx.quadraticCurveTo(1.1, -0.3, 0.4, -0.55);
            ctx.fill();
            ctx.stroke();

            ctx.restore();
        });
    }

    function drawLadybug(ctx, x, y, r, randoms, rarity, color, color2) {
        withTransform(ctx, x, y, r, () => {
            ctx.lineWidth = 0.195;

            ctx.fillStyle = F(colors.darkGray);
            ctx.strokeStyle = FB(colors.darkGray, "#000000", 0.125);
            ctx.beginPath();
            ctx.arc(0.5, 0, 0.5, 0, TAU);
            ctx.fill();
            ctx.stroke();

            const D2R = Math.PI / 180;

            const body = new Path2D();
            body.arc(0, 0, 1, 45 * D2R, -45 * D2R);
            body.arc(1.12, 0, 0.7, -118.3 * D2R, 118.3 * D2R, true);
            body.closePath();

            // body
            ctx.fillStyle = F(color);
            ctx.strokeStyle = FB(color, "#000000", 0.125);
            ctx.fill(body);
            ctx.stroke(body);

            // ---- random spots ----
            const rr = Array.isArray(randoms) ? randoms : [];
            const n = Math.min(10, Math.max(1, 1 + Math.floor(((rr[6] ?? 0.5) * 10)))); // 1..10 from randoms[6]

            const fract = (v) => v - Math.floor(v);
            const rand01 = (i, salt) => {
                const base = rr.length ? (rr[(i * 3 + salt) % rr.length] ?? 0.5) : 0.5;
                return fract(Math.sin((base + 1) * 1000 + i * 12.9898 + salt * 78.233) * 43758.5453);
            };

            ctx.save();
            ctx.clip(body);

            ctx.fillStyle = F(color2); // spots
            ctx.lineWidth = 0.12;

            const placed = [];
            let done = 0;

            for (let t = 0; done < n && t < n * 10; t++) {
                const u = rand01(t, 0);
                const v = rand01(t, 1);
                const s = rand01(t, 2);

                // spot position range inside the shell-ish area (clip will hard-limit it anyway)
                const px = 0.05 + u * 1.05;    // ~[0.05..1.10]
                const py = -0.55 + v * 1.10;   // ~[-0.55..0.55]
                const sr = 0.10 + s * 0.16;    // ~[0.10..0.26]

                // simple overlap avoidance
                let ok = true;
                if (!ok) continue;

                placed.push({ x: px, y: py, r: sr });

                ctx.beginPath();
                ctx.arc(px, py, sr * Math.pow(1.15, rarity), 0, Math.PI * 2);
                ctx.fill();

                done++;
            }

            ctx.restore();

            ctx.strokeStyle = FB(color, "#000000", 0.125);
            ctx.stroke(body);

            //antennae
            ctx.lineWidth = 0.12;
            ctx.fillStyle = F(colors.darkGray);
            ctx.strokeStyle = F(colors.darkGray);

            ctx.beginPath();
            ctx.moveTo(0.9, 0.19);
            ctx.quadraticCurveTo(1.12, 0.19, 1.35, 0.43);
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(1.35, 0.43, 0.15, 0, TAU);
            ctx.fill();

            ctx.beginPath();
            ctx.moveTo(0.9, -0.19);
            ctx.quadraticCurveTo(1.12, -0.19, 1.35, -0.43);
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(1.35, -0.43, 0.15, 0, TAU);
            ctx.fill();
        });
    }

    function drawCentipede(ctx, x, y, r, t, color, id) {
        withTransform(ctx, x, y, r, () => {
            ctx.lineWidth = 0.195;

            ctx.fillStyle = F(colors.darkGray);
            ctx.strokeStyle = F(colors.darkGray);
            ctx.beginPath();
            ctx.arc(0, 0.8, 0.375, 0, TAU);
            ctx.fill();
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(0, -.8, 0.375, 0, TAU);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = F(color);
            ctx.strokeStyle = FB(color, "#000000", 0.125);
            ctx.beginPath();
            ctx.arc(0, 0, 1, 0, TAU);
            ctx.fill();
            ctx.stroke();

            //antennae
            if (id === null) {
                ctx.lineWidth = 0.07;
                ctx.fillStyle = F(colors.darkGray);
                ctx.strokeStyle = F(colors.darkGray);
                ctx.save();
                ctx.scale(1.35, 1.35);
                ctx.translate(-.29, 0);

                ctx.beginPath();
                ctx.moveTo(0.9, 0.19);
                ctx.quadraticCurveTo(1.12, 0.19, 1.35, 0.53);
                ctx.stroke();

                ctx.beginPath();
                ctx.arc(1.35, 0.53, 0.11, 0, TAU);
                ctx.fill();

                ctx.beginPath();
                ctx.moveTo(0.9, -0.19);
                ctx.quadraticCurveTo(1.12, -0.19, 1.35, -0.53);
                ctx.stroke();

                ctx.beginPath();
                ctx.arc(1.35, -0.53, 0.11, 0, TAU);
                ctx.fill();
                ctx.restore();
            }
        });
    }

    function drawHelCentipede(ctx, x, y, r, t, id) {
        withTransform(ctx, x, y, r, () => {
            ctx.lineWidth = 0.195;

            ctx.fillStyle = F(colors.darkGray);
            ctx.strokeStyle = F(colors.darkGray);
            ctx.beginPath();
            ctx.arc(0, 0.8, 0.375, 0, TAU);
            ctx.fill();
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(0, -.8, 0.375, 0, TAU);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = F(colors.hellMobColor);
            ctx.strokeStyle = FB(colors.hellMobColor, "#000000", 0.125);
            ctx.beginPath();
            ctx.arc(0, 0, 1, 0, TAU);
            ctx.fill();
            ctx.stroke();

            //antennae
            if (id === null) {
                ctx.lineWidth = 0.07;
                ctx.fillStyle = F(colors.darkGray);
                ctx.strokeStyle = F(colors.darkGray);
                ctx.save();
                ctx.scale(1.35, 1.35);
                ctx.translate(-.29, 0);

                ctx.beginPath();
                ctx.moveTo(0.9, 0.19);
                ctx.quadraticCurveTo(1.12, 0.19, 1.35, 0.53);
                ctx.stroke();

                ctx.beginPath();
                ctx.arc(1.35, 0.53, 0.11, 0, TAU);
                ctx.fill();

                ctx.beginPath();
                ctx.moveTo(0.9, -0.19);
                ctx.quadraticCurveTo(1.12, -0.19, 1.35, -0.53);
                ctx.stroke();

                ctx.beginPath();
                ctx.arc(1.35, -0.53, 0.11, 0, TAU);
                ctx.fill();
                ctx.restore();
            }

            if (id === 10) {
                ctx.lineWidth = 0.07;
                ctx.fillStyle = F(colors.darkGray);
                ctx.strokeStyle = F(colors.darkGray);
                ctx.save();
                ctx.scale(1.35, 1.35);
                ctx.translate(-.29, 0);

                ctx.beginPath();
                ctx.moveTo(0.9, 0.19);
                ctx.quadraticCurveTo(1.12, 0.19, 1.35, 0.53);
                ctx.stroke();

                ctx.beginPath();
                ctx.arc(1.35, 0.53, 0.11, 0, TAU);
                ctx.fill();

                ctx.beginPath();
                ctx.moveTo(0.9, -0.19);
                ctx.quadraticCurveTo(1.12, -0.19, 1.35, -0.53);
                ctx.stroke();

                ctx.beginPath();
                ctx.arc(1.35, -0.53, 0.11, 0, TAU);
                ctx.fill();
                ctx.restore();
            }
        });
    }

    function drawMilipede(ctx, x, y, r, t, color, id) {
        withTransform(ctx, x, y, r, () => {
            ctx.lineWidth = 0.254;

            ctx.fillStyle = F(colors.darkGray);
            ctx.strokeStyle = F(colors.darkGray);
            ctx.beginPath();
            ctx.arc(0, 0.99, 0.275, 0, TAU);
            ctx.fill();
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(0, -.99, 0.275, 0, TAU);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = F(colors.roachHead);
            ctx.strokeStyle = FB(colors.roachHead, "#000000", 0.125);
            ctx.beginPath();
            ctx.arc(0, 0, 1, 0, TAU);
            ctx.fill();
            ctx.stroke();

            //antennae
            if (id === null) {
                ctx.save();
                ctx.scale(0.7, 0.7);
                ctx.translate(0.85, 0);

                ctx.lineWidth = 0.054;
                ctx.fillStyle = F(colors.darkGray);
                ctx.strokeStyle = F(colors.darkGray);
                ctx.beginPath();
                ctx.moveTo(-.1, 0.55);
                ctx.lineTo(1.5, 1.3);
                ctx.quadraticCurveTo(0.6, 0.3, -.1, 0.55);
                ctx.fill();
                ctx.stroke();
                ctx.beginPath();
                ctx.moveTo(-.1, -0.55);
                ctx.lineTo(1.5, -1.3);
                ctx.quadraticCurveTo(0.6, -0.3, -.1, -0.55);
                ctx.fill();
                ctx.stroke();
                ctx.restore();
            }
        });
    }

    function drawQueenAnt(ctx, x, y, r, t) {
        const s = r;
        const anim = Math.sin(t * 8) * 0.05;
        const wing = Math.sin(t * 12) * 0.077;

        withTransform(ctx, x, y, s, () => {
            ctx.lineWidth = 0.23;

            ctx.strokeStyle = F(colors.darkGray);
            ctx.beginPath();
            ctx.moveTo(0.4, 0.55);
            ctx.lineTo(1.75, 0.15 + anim);
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(0.4, -0.55);
            ctx.lineTo(1.75, -0.15 - anim);
            ctx.stroke();

            ctx.strokeStyle = FB(colors.ants, "#000000", 0.15);
            ctx.fillStyle = F(colors.ants);

            ctx.beginPath();
            ctx.arc(-0.75, 0, 1.05, 0, TAU);
            ctx.fill();
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(0, 0, 0.85, 0, TAU);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = F("#9999ff");
            ctx.globalAlpha = 0.6;
            ctx.save();
            ctx.rotate(wing - 0.2);
            ctx.translate(0, 0.3);

            ctx.beginPath();
            ctx.ellipse(-0.92 / 2, 0, 0.92, 0.35, 0, 0, TAU);
            ctx.fill();
            ctx.restore();

            ctx.save();
            ctx.rotate(-wing + 0.2);
            ctx.translate(0, -0.3);
            ctx.beginPath();
            ctx.ellipse(-0.92 / 2, 0, 0.92, 0.35, 0, 0, TAU);
            ctx.fill();
            ctx.restore();

            ctx.globalAlpha = 1;
            ctx.strokeStyle = FB(colors.ants, "#000000", 0.15);
            ctx.fillStyle = F(colors.ants);
            ctx.beginPath();
            ctx.arc(0.75, 0, 0.65, 0, TAU);
            ctx.fill();
            ctx.stroke();

            ctx.save();
            ctx.scale(0.7, 0.7);
            ctx.translate(0.5, 0);

            ctx.strokeStyle = F(colors.darkGray);
            ctx.fillStyle = F(colors.darkGray);
            ctx.beginPath();
            ctx.moveTo(0.4, 0.25);
            ctx.lineTo(2, 1);
            ctx.quadraticCurveTo(1.2, 0.3, 0.4, 0.25);
            ctx.fill();
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(0.4, -0.25);
            ctx.lineTo(2, -1);
            ctx.quadraticCurveTo(1.2, -0.3, 0.4, -0.25);
            ctx.fill();
            ctx.stroke();

            ctx.restore();
        });
    }

    function drawFly(ctx, x, y, r, t) {
        const s = r;
        const wing = Math.sin(t * 12) * 0.077;

        withTransform(ctx, x, y, s, () => {
            ctx.lineWidth = 0.375;

            ctx.strokeStyle = FB(colors.ants, "#000000", 0.15);
            ctx.fillStyle = F(colors.ants);

            ctx.beginPath();
            ctx.arc(0, 0, 0.8, 0, TAU);
            ctx.fill();
            ctx.stroke();

            ctx.save();
            ctx.scale(1.35, 1.35);
            ctx.translate(0.153, 0);
            ctx.fillStyle = F("#ffffff");
            ctx.globalAlpha = 0.3;
            ctx.save();
            ctx.rotate(wing - 0.2);
            ctx.translate(0, 0.3);

            ctx.beginPath();
            ctx.ellipse(-0.92 / 2, 0, 0.5125, 0.35, 0, 0, TAU);
            ctx.fill();
            ctx.restore();

            ctx.save();
            ctx.rotate(-wing + 0.2);
            ctx.translate(0, -0.3);
            ctx.beginPath();
            ctx.ellipse(-0.92 / 2, 0, 0.5125, 0.35, 0, 0, TAU);
            ctx.fill();
            ctx.restore();
            ctx.restore();
        });
    }

    function drawMoth(ctx, x, y, r, t) {
        const s = r * 1.25;
        const wing = Math.sin(t * 12) * 0.077;
        const wiggle = Math.sin(t * 5) * 0.025;

        withTransform(ctx, x, y, s, () => {
            const stinger = F(colors.stingerBlack);
            ctx.lineWidth = 0.21;

            ctx.strokeStyle = FB(colors.scorpionBrown, "#000000", 0.15);
            ctx.fillStyle = F(colors.scorpionBrown);

            ctx.beginPath();
            ctx.arc(0, 0, 0.8, 0, TAU);
            ctx.fill();
            ctx.stroke();

            ctx.save();
            ctx.scale(1.35, 1.35);
            ctx.translate(0.153, 0);
            ctx.fillStyle = F("#ffffff");
            ctx.globalAlpha = 0.3;
            ctx.save();
            ctx.rotate(wing - 0.2);
            ctx.translate(0, 0.273);

            ctx.beginPath();
            ctx.ellipse(-0.92 / 2, 0, 0.5125, 0.35, 0, 0, TAU);
            ctx.fill();
            ctx.restore();

            ctx.save();
            ctx.rotate(-wing + 0.2);
            ctx.translate(0, -0.273);
            ctx.beginPath();
            ctx.ellipse(-0.92 / 2, 0, 0.5125, 0.35, 0, 0, TAU);
            ctx.fill();
            ctx.restore();
            ctx.restore();

            //antennae
            ctx.save();
            ctx.scale(1.25, 1.25);
            ctx.translate(-0.45, 0);
            ctx.lineWidth = 0.08;
            ctx.fillStyle = stinger;
            ctx.strokeStyle = stinger;

            ctx.beginPath();
            ctx.moveTo(0.9, 0.19);
            ctx.quadraticCurveTo(1.12, 0.19, 1.35, 0.43 + wiggle);
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(1.35, 0.43 + wiggle, 0.15, 0, TAU);
            ctx.fill();

            ctx.beginPath();
            ctx.moveTo(0.9, -0.19);
            ctx.quadraticCurveTo(1.12, -0.19, 1.35, -0.43 - wiggle);
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(1.35, -0.43 - wiggle, 0.15, 0, TAU);
            ctx.fill();
            ctx.restore();
        });
    }

    function drawStonefly(ctx, x, y, r, t) {
        const s = r;
        const anim = Math.sin(t * 8) * 0.05;
        const wing = Math.sin(t * 8) * 0.077;

        withTransform(ctx, x, y, s, () => {
            ctx.lineWidth = 0.31;

            ctx.strokeStyle = F(colors.darkGray);
            ctx.beginPath();
            ctx.moveTo(0.4, 0.55);
            ctx.lineTo(1.75, 0.15 + anim);
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(0.4, -0.55);
            ctx.lineTo(1.75, -0.15 - anim);
            ctx.stroke();
            const color = blendHex(colors.diepTriangle, colors.beetlePurple, 0.5);
            ctx.strokeStyle = FB(color, "#000000", 0.15);
            ctx.fillStyle = F(color);

            ctx.beginPath();
            ctx.ellipse(-0.35, 0, 0.95, 0.6, 0, 0, TAU);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = F("#ffffff");
            ctx.globalAlpha = 0.6;
            ctx.save();
            ctx.rotate(wing - 0.2);
            ctx.translate(0, 0.3);

            ctx.beginPath();
            ctx.ellipse(-0.92 / 2, 0, 0.92, 0.35, 0, 0, TAU);
            ctx.fill();
            ctx.restore();

            ctx.save();
            ctx.rotate(-wing + 0.2);
            ctx.translate(0, -0.3);
            ctx.beginPath();
            ctx.ellipse(-0.92 / 2, 0, 0.92, 0.35, 0, 0, TAU);
            ctx.fill();
            ctx.restore();

            ctx.globalAlpha = 1;
            ctx.strokeStyle = FB(colors.wasp, "#000000", 0.15);
            ctx.fillStyle = F(colors.wasp);
            ctx.beginPath();
            ctx.arc(0.75, 0, 0.65, 0, TAU);
            ctx.fill();
            ctx.stroke();

            ctx.save();
            ctx.scale(0.7, 0.7);
            ctx.translate(0.5, 0);

            ctx.strokeStyle = F(colors.darkGray);
            ctx.fillStyle = F(colors.darkGray);
            ctx.beginPath();
            ctx.moveTo(0.4, 0.25);
            ctx.lineTo(3, 1);
            ctx.quadraticCurveTo(2.2, 0.3, 0.4, 0.25);
            ctx.fill();
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(0.4, -0.25);
            ctx.lineTo(3, -1);
            ctx.quadraticCurveTo(2.2, -0.3, 0.4, -0.25);
            ctx.fill();
            ctx.stroke();

            ctx.restore();
        });
    }

    function rotPoint(x, y, angle) {
        const c = Math.cos(angle);
        const s = Math.sin(angle);

        return {
            x: x * c - y * s,
            y: x * s + y * c
        };
    }

    function rotatedArcTo(ctx, ox, oy, angle, x1, y1, x2, y2, radius) {
        const p1 = rotPoint(x1, y1, angle);
        const p2 = rotPoint(x2, y2, angle);

        ctx.arcTo(
            ox + p1.x, oy + p1.y,
            ox + p2.x, oy + p2.y,
            radius
        );
    }

    function drawClam(ctx, x, y, r) {
        withTransform(ctx, x, y, r, () => {
            ctx.save();
            ctx.scale(1 / 50, 1 / 50);
            ctx.translate(-20, 0);

            ctx.lineWidth = 7.5;
            ctx.fillStyle = F(colors.cumWhite);
            ctx.strokeStyle = FB(colors.cumWhite, "#000000", 0.125);
            ctx.beginPath();
            ctx.moveTo(-35, 25);
            ctx.quadraticCurveTo(-20, 0, -35, -25);
            ctx.quadraticCurveTo(10, 0, -35, 25);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(-15, 20);
            ctx.lineTo(22, 45);

            // Front scalloped edge: 6 half-arcs placed along a curved front
            const scallops = 6;

            const cx = 22.5;
            const cy = 0;

            // overall front curve
            const rx = 35;
            const ry = 45;

            // scallop size
            const scallopRadius = 13;

            function pointOnEllipse(t) {
                return {
                    x: cx + Math.cos(t) * rx,
                    y: cy + Math.sin(t) * ry
                };
            }

            function drawArcBetween(p0, p1, bulge) {
                const mx = (p0.x + p1.x) / 2;
                const my = (p0.y + p1.y) / 2;

                const dx = p1.x - p0.x;
                const dy = p1.y - p0.y;
                const len = Math.hypot(dx, dy) || 1;

                // outward normal, toward the right side of the clam
                const nx = dy / len;
                const ny = -dx / len;

                const c = {
                    x: mx + nx * bulge,
                    y: my + ny * bulge
                };

                const a0 = Math.atan2(p0.y - c.y, p0.x - c.x);
                const a1 = Math.atan2(p1.y - c.y, p1.x - c.x);

                ctx.arc(c.x, c.y, scallopRadius, a0, a1, true);
            }

            for (let i = 0; i < scallops; i++) {
                const t0 = Math.PI / 2 - (Math.PI * i) / scallops;
                const t1 = Math.PI / 2 - (Math.PI * (i + 1)) / scallops;

                const p0 = pointOnEllipse(t0);
                const p1 = pointOnEllipse(t1);

                if (i === 0) {
                    ctx.lineTo(p0.x, p0.y);
                }

                drawArcBetween(p0, p1, 10);
            }

            ctx.lineTo(-15, -20);
            ctx.quadraticCurveTo(-40, 0, -15, 20);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(-10, 10);
            ctx.lineTo(25, 25);
            ctx.closePath();
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(-10, -10);
            ctx.lineTo(25, -25);
            ctx.closePath();
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(-5, 3);
            ctx.lineTo(35, 12);
            ctx.closePath();
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(-5, -3);
            ctx.lineTo(35, -12);
            ctx.closePath();
            ctx.stroke();

            ctx.restore();
        });
    }

    function drawBeetle(ctx, x, y, r, t, faction) {
        const s = r;
        const time = t ?? nowSec();
        const bob = Math.sin(time * 5) * 0.075;

        withTransform(ctx, x, y, s, () => {
            ctx.lineWidth = 0.175;
            ctx.fillStyle = ctx.strokeStyle = F(colors.darkGray);
            ctx.save();
            ctx.rotate(bob + .15);
            ctx.translate(0, -0.7);
            ctx.beginPath();
            ctx.moveTo(0.5, 0.8);
            ctx.quadraticCurveTo(0.99, 1.5, 1.8, 0.75);
            ctx.quadraticCurveTo(0.99, 1.1, 0.5, 0.3);
            ctx.fill();
            ctx.stroke();
            ctx.restore();

            ctx.save();
            ctx.rotate(-bob - .15);
            ctx.translate(0, 0.7);
            ctx.beginPath();
            ctx.moveTo(0.5, -0.8);
            ctx.quadraticCurveTo(0.99, -1.5, 1.8, -0.75);
            ctx.quadraticCurveTo(0.99, -1.1, 0.5, -0.3);
            ctx.fill();
            ctx.stroke();
            ctx.restore();

            const color =
                faction === 1 || faction === "PLAYER" || faction === "player"
                    ? colors.playerYellow
                    : colors.beetlePurple;
            ctx.fillStyle = F(color);
            ctx.strokeStyle = FB(color, "#000000", 0.15);
            const height = 1;
            ctx.beginPath();
            ctx.moveTo(-1, 0);
            ctx.bezierCurveTo(-1, height, 1, height, 1, 0);
            ctx.bezierCurveTo(1, -height, -1, -height, -1, 0);
            ctx.fill();
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(-0.5, 0);
            ctx.quadraticCurveTo(0, 0.05, 0.5, 0);
            ctx.stroke();

            ctx.fillStyle = FB(color, "#000000", 0.15);
            ctx.beginPath();
            ctx.arc(-0.47, 0.264, 0.11, 0, TAU);
            ctx.fill();
            ctx.beginPath();
            ctx.arc(-0.47, -0.264, 0.11, 0, TAU);
            ctx.fill();
            ctx.beginPath();
            ctx.arc(0.47, 0.264, 0.11, 0, TAU);
            ctx.fill();
            ctx.beginPath();
            ctx.arc(0.47, -0.264, 0.11, 0, TAU);
            ctx.fill();
            ctx.beginPath();
            ctx.arc(0, 0.35, 0.11, 0, TAU);
            ctx.fill();
            ctx.beginPath();
            ctx.arc(0, -0.35, 0.11, 0, TAU);
            ctx.fill();
        });
    }

    function drawMechaBeetle(ctx, x, y, r, t) {
        const s = r;
        const time = t ?? nowSec();
        const bob = Math.sin(time * 5) * 0.075;

        withTransform(ctx, x, y, s, () => {
            ctx.lineWidth = 0.175;
            ctx.fillStyle = ctx.strokeStyle = F(colors.darkGray);
            ctx.save();
            ctx.scale(1, bob * 7.5);

            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(-1.5, 0);
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(-1.5, 0.3, 0.25, 0, TAU);
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(-1.5, -0.3, 0.25, 0, TAU);
            ctx.stroke();

            ctx.restore();

            ctx.save();
            ctx.rotate(bob + .15);
            ctx.translate(0, -0.7);
            ctx.beginPath();
            ctx.moveTo(0.5, 0.8);
            ctx.quadraticCurveTo(0.99, 1.5, 1.8, 0.75);
            ctx.quadraticCurveTo(0.99, 1.1, 0.5, 0.3);
            ctx.fill();
            ctx.stroke();
            ctx.restore();

            ctx.save();
            ctx.rotate(-bob - .15);
            ctx.translate(0, 0.7);
            ctx.beginPath();
            ctx.moveTo(0.5, -0.8);
            ctx.quadraticCurveTo(0.99, -1.5, 1.8, -0.75);
            ctx.quadraticCurveTo(0.99, -1.1, 0.5, -0.3);
            ctx.fill();
            ctx.stroke();
            ctx.restore();

            ctx.fillStyle = F(colors.mecha);
            ctx.strokeStyle = FB(colors.mecha, "#000000", 0.15);
            const height = 1;
            ctx.beginPath();
            ctx.moveTo(-1, 0);
            ctx.bezierCurveTo(-1, height, 1, height, 1, 0);
            ctx.bezierCurveTo(1, -height, -1, -height, -1, 0);
            ctx.fill();
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(-0.5, 0);
            ctx.quadraticCurveTo(0, 0.05, 0.5, 0);
            ctx.stroke();

            ctx.strokeStyle = F(colors.ladybugRed);
            ctx.lineWidth = .09;
            ctx.beginPath();
            ctx.moveTo(-0.47, 0.264);
            ctx.lineTo(0, 0.35);
            ctx.lineTo(0.47, 0.264);
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(-0.47, -0.264);
            ctx.lineTo(0, -0.35);
            ctx.lineTo(0.47, -0.264);
            ctx.stroke();

            ctx.fillStyle = FB(colors.mecha, "#000000", 0.15);
            ctx.beginPath();
            ctx.arc(-0.47, 0.264, 0.11, 0, TAU);
            ctx.fill();
            ctx.beginPath();
            ctx.arc(-0.47, -0.264, 0.11, 0, TAU);
            ctx.fill();
            ctx.beginPath();
            ctx.arc(0.47, 0.264, 0.11, 0, TAU);
            ctx.fill();
            ctx.beginPath();
            ctx.arc(0.47, -0.264, 0.11, 0, TAU);
            ctx.fill();
            ctx.beginPath();
            ctx.arc(0, 0.35, 0.11, 0, TAU);
            ctx.fill();
            ctx.beginPath();
            ctx.arc(0, -0.35, 0.11, 0, TAU);
            ctx.fill();
        });
    }

    function drawPillBug(ctx, x, y, r, t) {
        const s = r;
        const wiggle = Math.sin(t * 5) * 0.025;

        withTransform(ctx, x, y, s, () => {
            ctx.lineWidth = 0.175;
            ctx.strokeStyle = F(colors.darkGray);

            drawLegs(ctx, t, 0.47, 0.47);

            ctx.fillStyle = F(colors.lighterBlack);
            ctx.strokeStyle = FB(colors.lighterBlack, "#000000", 0.15);
            ctx.save();
            ctx.beginPath();
            ctx.ellipse(0, 0, 1, 0.8, 0, 0, TAU);
            ctx.fill();
            ctx.stroke();
            ctx.clip();

            ctx.lineWidth = 0.075;
            for (let i = 0; i < 7; i++) {
                const width = 0.1 + ((i + 1) * 0.3);
                const rx = Math.max(0, width / 1.35); // clamp
                ctx.beginPath();
                ctx.ellipse(0, 0, rx, 1, 0, 0, TAU);
                ctx.stroke();
            }
            ctx.restore();

            ctx.lineWidth = 0.10;
            ctx.fillStyle = ctx.strokeStyle = F(colors.stingerBlack);

            ctx.beginPath();
            ctx.moveTo(0.95, 0.26);
            ctx.quadraticCurveTo(1.26, 0.28, 1.48, 0.59 + wiggle);
            ctx.quadraticCurveTo(1.16, 0.40, 0.95, 0.26);
            ctx.moveTo(0.95, -0.26);
            ctx.quadraticCurveTo(1.26, -0.28, 1.48, -0.59 - wiggle);
            ctx.quadraticCurveTo(1.16, -0.40, 0.95, -0.26);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
        });
    }

    function drawMite(ctx, x, y, r, t) {
        const s = r;
        const v = Math.sin(t * 5) * 0.025;

        withTransform(ctx, x, y, s, () => {
            ctx.lineWidth = 0.275;
            ctx.strokeStyle = FB(colors.ladybugRed, "#000000", 0.35);

            drawLegs(ctx, t, 0.57, 0.67);

            ctx.beginPath();
            ctx.moveTo(0.5, 0.2);
            ctx.quadraticCurveTo(1.7, 0.8, 2, 0.7 + v);
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(0.5, -0.2);
            ctx.quadraticCurveTo(1.7, -0.8, 2, -0.7 - v);
            ctx.stroke();

            ctx.fillStyle = F(colors.ladybugRed);
            ctx.strokeStyle = FB(colors.ladybugRed, "#000000", 0.15);
            ctx.beginPath();
            ctx.ellipse(-.3, 0, 1, 0.8, 0, 0, TAU);
            ctx.fill();
            ctx.stroke();

            ctx.beginPath();
            ctx.ellipse(.7, 0, 0.55, 0.63, 0, 0, TAU);
            ctx.fill();
            ctx.stroke();

        });
    }

    function drawScawwyBeetle(ctx, x, y, r, t) {
        const s = r;
        const time = t ?? nowSec();
        const bob = Math.sin(time * 5) * 0.075;

        withTransform(ctx, x, y, s, () => {
            ctx.lineWidth = 0.175;

            ctx.fillStyle = F(colors.darkGray);

            const teethCount = 6;     // how many spikes
            const ringR = 0.73;        // radius of the teeth circle
            const toothLen = 0.29;     // spike length toward center
            const toothW = 0.135;      // spike base width

            const arc = TAU / 4.6799;          // how wide the "tooth fan" is (same as your old spread)
            const centerAng = Math.PI;     // LEFT side of the teeth circle
            const step = (teethCount <= 1) ? 0 : arc / (teethCount - 1);

            for (let i = 0; i < teethCount; i++) {
                const gog = Math.sin(time * 3 + i) * 0.075;

                const ang = centerAng - arc * 0.5 + i * step;

                const ox = Math.cos(ang) * ringR + 1.32;
                const oy = Math.sin(ang) * ringR;

                // direction toward center (fixed)
                let dx = -Math.cos(ang);
                let dy = -Math.sin(ang);

                // normalize so the push is actually “forward”
                const inv = 1 / Math.hypot(dx, dy);
                dx *= inv;
                dy *= inv;

                const slide = gog * 0.3;   // scale to taste
                const sox = ox + dx * slide;
                const soy = oy + dy * slide;

                const px = -dy;
                const py = dx;

                const bx1 = ox + px * (toothW * 0.5);
                const by1 = oy + py * (toothW * 0.5);
                const bx2 = ox - px * (toothW * 0.5);
                const by2 = oy - py * (toothW * 0.5);

                // move tip back/forward along facing direction
                const len = toothLen + gog;          // or toothLen * (1 + gog)
                const tx = sox + dx * len;
                const ty = soy + dy * len;

                ctx.beginPath();
                ctx.moveTo(bx1, by1);
                ctx.lineTo(bx2, by2);
                ctx.lineTo(tx, ty);
                ctx.closePath();
                ctx.fill();
            }

            ctx.fillStyle = F(colors.hellMobColor);
            ctx.strokeStyle = FB(colors.hellMobColor, "#000000", 0.15);
            const path = new Path2D("M 0 -0.74982503 C -0.4999995 -0.74982503 -0.99993896 -0.4999995 -0.99993896 0 C -0.99993896 0.77247497 0.19331772 0.94806099 0.73638916 0.52709961 A 0.77485514 0.86942399 0 0 1 0.57567546 0 A 0.77485514 0.86942399 0 0 1 0.73638916 -0.52709961 C 0.54483131 -0.67558552 0.27247547 -0.74982503 0 -0.74982503 z");
            ctx.fill(path);
            ctx.stroke(path);

            // Giant pentagram decoration
            ctx.save();
            ctx.scale(bob - 1, bob - 1);
            ctx.translate(0.2, 0);
            ctx.rotate(time);
            ctx.lineWidth = 0.04;
            ctx.strokeStyle = FB(colors.hellMobColor, "#000000", 0.35);
            ctx.fillStyle = FB(colors.hellMobColor, "#000000", 0.6);

            // optional faint glow effect
            ctx.shadowColor = FB(colors.hellMobColor, "#ff0000", 0.4);
            ctx.shadowBlur = 0.15;

            const outerR = 0.55;
            const innerR = outerR * 0.38;
            const rot = -Math.PI / 2;

            ctx.beginPath();

            for (let i = 0; i < 5; i++) {
                const outerAngle = rot + i * TAU / 5;
                const innerAngle = outerAngle + TAU / 10;

                const ox = Math.cos(outerAngle) * outerR;
                const oy = Math.sin(outerAngle) * outerR;

                const ix = Math.cos(innerAngle) * innerR;
                const iy = Math.sin(innerAngle) * innerR;

                if (i === 0) ctx.moveTo(ox, oy);
                else ctx.lineTo(ox, oy);

                ctx.lineTo(ix, iy);
            }

            ctx.closePath();
            ctx.stroke();

            ctx.restore();
        });
    }

    function drawRockMob(ctx, x, y, r, rands, rarity) {
        withTransform(ctx, x, y, r, () => {
            const R = (i) => {
                const v = rands[i % rands.length];
                return v == null ? 0.5 : v;
            };

            ctx.save();
            ctx.lineWidth = 2.32 / r;
            ctx.lineJoin = "round";

            const pointCount = 5 + Math.floor(R(1) * 1.2 * R(2)) + rarity;
            const baseRadius = 1.0;
            const variance = 0.15;

            // Build rock shape
            ctx.beginPath();

            for (let i = 0; i < pointCount; i++) {
                const angle = (i / pointCount) * Math.PI * 2;

                const offset = (R(i) - 0.5) * 2; // -1 to 1
                const radius = baseRadius + offset * variance;

                const px = Math.cos(angle) * radius;
                const py = Math.sin(angle) * radius;

                if (i === 0) ctx.moveTo(px, py);
                else ctx.lineTo(px, py);
            }

            ctx.closePath();

            ctx.fillStyle = F("#808080");
            ctx.strokeStyle = F("#696969");

            ctx.fill();
            ctx.stroke();

            // Spots clipped to rock
            ctx.save();
            ctx.clip();

            const spotCount = 4 + rarity;

            ctx.fillStyle = FB(colors.darkGray, "#ffffff", 0.31);

            for (let i = 0; i < spotCount; i++) {
                const ang = R(300 + i) * Math.PI * 2;
                const dist = 0.15 + R(350 + i) * 0.55;

                const sx = Math.cos(ang) * dist;
                const sy = Math.sin(ang) * dist;

                const spotRadius =
                    0.14 +
                    R(400 + i) * 0.08 +
                    rarity * 0.002;

                ctx.beginPath();
                ctx.arc(sx, sy, spotRadius, 0, Math.PI * 2);
                ctx.fill();
            }

            ctx.restore();


            ctx.beginPath();

            for (let i = 0; i < pointCount; i++) {
                const angle = (i / pointCount) * Math.PI * 2;

                const offset = (R(i) - 0.5) * 2; // -1 to 1
                const radius = baseRadius + offset * variance;

                const px = Math.cos(angle) * radius;
                const py = Math.sin(angle) * radius;

                if (i === 0) ctx.moveTo(px, py);
                else ctx.lineTo(px, py);
            }

            ctx.closePath();

            ctx.strokeStyle = F("#696969");

            ctx.stroke();
            ctx.restore();
        });
    }

    function drawCactusMob(ctx, x, y, r, rands, rarity) {
        withTransform(ctx, x, y, r, () => {
            ctx.lineWidth = 2.32 / r;
            const rand1 = rands[0];
            const radius = 1; // Fixed radius for consistent size
            const sides = Math.floor(rand1) + rarity + 8;

            // --- prepare vertex angles & positions ---
            const verts = [];
            for (let i = 0; i < sides; i++) {
                const angle = (i / sides) * 2 * Math.PI;
                const vx = Math.cos(angle) * radius;
                const vy = Math.sin(angle) * radius;
                verts.push({ angle, x: vx, y: vy });
            }

            ctx.fillStyle = ctx.strokeStyle = F(colors.stingerBlack);
            for (let i = 0; i < verts.length; i++) {
                const { angle, x: vx, y: vy } = verts[i];

                // outward unit vector and perpendicular
                const ux = Math.cos(angle);
                const uy = Math.sin(angle);
                const px = -Math.sin(angle);
                const py = Math.cos(angle);

                // scale params for thorn size (tweak these to taste)
                const tipLen = radius * 0.09;     // how far the tip sticks out from the vertex
                const baseInset = radius * 0.21;  // how much the base is inset toward the center
                const baseHalf = radius * 0.06;   // half-width of the base of the triangular thorn

                // tip point (further out than the vertex)
                const tipX = ux * (radius + tipLen);
                const tipY = uy * (radius + tipLen);

                // base points (slightly inward from the vertex, left and right along perpendicular)
                const baseCenterX = ux * (radius - baseInset);
                const baseCenterY = uy * (radius - baseInset);
                const baseLeftX = baseCenterX + px * baseHalf;
                const baseLeftY = baseCenterY + py * baseHalf;
                const baseRightX = baseCenterX - px * baseHalf;
                const baseRightY = baseCenterY - py * baseHalf;

                // draw the triangle
                ctx.beginPath();
                ctx.moveTo(baseLeftX, baseLeftY);
                ctx.lineTo(tipX, tipY);
                ctx.lineTo(baseRightX, baseRightY);
                ctx.closePath();
                ctx.fill();
                ctx.stroke();
            }

            ctx.beginPath();

            for (let i = 0; i <= sides; i++) {
                // Calculate the angle for each vertex (use same paramization so shape matches thorns)
                const angle = (i / sides) * 2 * Math.PI;

                // Calculate the vertex position
                const x = Math.cos(angle) * radius;
                const y = Math.sin(angle) * radius;

                if (i === 0) {
                    // Move to the first vertex
                    ctx.moveTo(x, y);
                } else {
                    // Calculate the midpoint between the current and previous vertex
                    const prevAngle = ((i - 1) / sides) * 2 * Math.PI;
                    const midX =
                        Math.cos(prevAngle + (angle - prevAngle) / 2) * radius * 0.8; // Bulge inward
                    const midY =
                        Math.sin(prevAngle + (angle - prevAngle) / 2) * radius * 0.8; // Bulge inward

                    // Draw a quadratic curve
                    ctx.quadraticCurveTo(midX, midY, x, y);
                }
            }
            ctx.strokeStyle = FB(colors.cactusGreen, "#000000", 0.15);
            ctx.fillStyle = F(colors.cactusGreen);

            ctx.closePath();
            ctx.fill();
            ctx.stroke();

        });
    }

    function drawStalagmite(ctx, x, y, r, rands, rarity) {
        withTransform(ctx, x, y, r, () => {
            ctx.lineWidth = 2.32 / r;

            ctx.fillStyle = F(colors.crafting);
            ctx.strokeStyle = FB(colors.crafting, "#000000", 0.15);

            // Safe rand accessor: uses rands[#] like you asked.
            const R = (i) => {
                const v = rands[i % rands.length];
                return (v == null ? 0.5 : v);
            };

            const radius = 1;
            const spikeCount = 8 + rarity + Math.floor(R(0) * 3);
            const spikeScale = 0.18 + rarity * 0.012;

            for (let i = 0; i < spikeCount; i++) {
                const baseAngle = (i / spikeCount) * 2 * Math.PI;
                const jitter = (R(51 + i * 3) - 0.5) * (0.35 / spikeCount) * 2 * Math.PI;
                const angle = baseAngle + jitter;
                const ux = Math.cos(angle), uy = Math.sin(angle);
                const px = -Math.sin(angle), py = Math.cos(angle);
                const len = radius * (spikeScale * (0.9 + R(52 + i * 3) * 1.6));
                const halfBase = radius * (0.255 + rarity * 0.003);
                const halfVar = radius * (0.018 + rarity * 0.0015);
                const half = halfBase + (R(90 + i) - 0.5) * 2 * halfVar;
                const inset = radius * (0.12 + R(20 + i) * 0.14);
                const bend = (R(170 + i) - 0.5) * radius * (0.10 + rarity * 0.01);
                const tipX = ux * (radius + len) + px * bend;
                const tipY = uy * (radius + len) + py * bend;
                const baseCX = ux * (radius - inset);
                const baseCY = uy * (radius - inset);
                const baseLX = baseCX + px * half;
                const baseLY = baseCY + py * half;
                const baseRX = baseCX - px * half;
                const baseRY = baseCY - py * half;

                ctx.beginPath();
                ctx.moveTo(baseLX, baseLY);
                ctx.lineTo(tipX, tipY);
                ctx.lineTo(baseRX, baseRY);
                ctx.closePath();
                ctx.fill();
                ctx.stroke();
            }

            const pointCount = 10 + Math.floor(rands[1] * 1.2) + rarity;
            const baseRadius = 1.0;
            const variance = 0.15; // how blobby it gets

            ctx.beginPath();

            for (let i = 0; i < pointCount; i++) {
                const angle = (i / pointCount) * Math.PI * 2;

                // Map 0–1 random into radius variation
                const offset = (rands[i] - 0.25) * 1; // -1 to 1
                const radius = baseRadius + offset * variance;

                const px = Math.cos(angle) * radius;
                const py = Math.sin(angle) * radius;

                if (i === 0) ctx.moveTo(px, py);
                else ctx.lineTo(px, py);
            }

            ctx.closePath();

            ctx.fill();
            ctx.stroke();
        });
    }

    function drawFleshPillar(ctx, x, y, r, rands, rarity, t) {
        withTransform(ctx, x, y, r, () => {
            ctx.lineWidth = 2.32 / r;

            ctx.fillStyle = F(colors.fleshPillarTendril);
            ctx.strokeStyle = FB(colors.fleshPillarTendril, "#000000", 0.15);

            // Safe rand accessor: uses rands[#] like you asked.
            const R = (i) => {
                const v = rands[i % rands.length];
                return (v == null ? 0.5 : v);
            };

            const radius = 1;
            const spikeCount = 8 + rarity + Math.floor(R(0) * 3);
            const spikeScale = 0.18 + rarity * 0.022;

            for (let i = 0; i < spikeCount; i++) {
                const baseAngle = (i / spikeCount) * 2 * Math.PI;
                const jitter = (R(51 + i * 3) - 0.5) * (0.35 / spikeCount) * 2 * Math.PI;
                const angle = baseAngle + jitter;
                const ux = Math.cos(angle), uy = Math.sin(angle);
                const px = -Math.sin(angle), py = Math.cos(angle);
                const len = radius * (spikeScale * (0.9 + R(52 + i * 3) * 1.6));
                const halfBase = radius * (0.255 + rarity * 0.005);
                const halfVar = radius * (0.018 + rarity * 0.0015);
                const half = halfBase + (R(90 + i) - 0.5) * 2 * halfVar;
                const inset = radius * (0.12 + R(20 + i) * 0.14);
                const bend = (R(170 + i) - 0.5) * radius * (0.10 + rarity * 0.01);
                const wobblePhase = R(200 + i) * Math.PI * 2;
                const wobbleAmount = len * 0.25;

                const wobble =
                    Math.sin(t * 4 + wobblePhase) *
                    wobbleAmount;

                const tipX =
                    ux * (radius + len) +
                    px * (bend + wobble);

                const tipY =
                    uy * (radius + len) +
                    py * (bend + wobble);
                const baseCX = ux * (radius - inset);
                const baseCY = uy * (radius - inset);
                const baseLX = baseCX + px * half;
                const baseLY = baseCY + py * half;
                const baseRX = baseCX - px * half;
                const baseRY = baseCY - py * half;

                ctx.beginPath();
                ctx.moveTo(baseLX, baseLY);
                ctx.lineTo(tipX, tipY);
                ctx.lineTo(baseRX, baseRY);
                ctx.closePath();
                ctx.fill();
                ctx.stroke();
            }

            const pointCount = 10 + Math.floor(rands[1] * 1.2) + rarity;
            const baseRadius = 1.0;
            const variance = 0.15; // how blobby it gets

            ctx.fillStyle = F(colors.fleshPillarPink);
            ctx.strokeStyle = FB(colors.fleshPillarPink, "#000000", 0.15);
            ctx.save();
            ctx.beginPath();

            for (let i = 0; i < pointCount; i++) {
                const angle = (i / pointCount) * Math.PI * 2;

                // Map 0–1 random into radius variation
                const offset = (rands[i] - 0.25) * 1; // -1 to 1
                const radius = baseRadius + offset * variance;

                const px = Math.cos(angle) * radius;
                const py = Math.sin(angle) * radius;

                if (i === 0) ctx.moveTo(px, py);
                else ctx.lineTo(px, py);
            }

            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.clip();
            // Random flesh spots
            const spotCount = 4 + rarity;

            ctx.fillStyle = FB(colors.fleshPillarPink, "#000000", 0.075);

            for (let i = 0; i < spotCount; i++) {
                const ang = R(300 + i) * Math.PI * 2;

                const dist =
                    (0.15 + R(350 + i) * 0.55);

                const sx = Math.cos(ang) * dist;
                const sy = Math.sin(ang) * dist;

                const spotRadius =
                    0.34 +
                    R(400 + i) * 0.08 +
                    rarity * 0.002;

                // Slight pulsation
                const pulse =
                    1 +
                    Math.sin(t * 3 + R(450 + i) * Math.PI * 2) *
                    0.15;

                ctx.beginPath();
                ctx.arc(
                    sx,
                    sy,
                    spotRadius * pulse,
                    0,
                    Math.PI * 2
                );
                ctx.fill();
            }
            ctx.restore();

            ctx.beginPath();

            for (let i = 0; i < pointCount; i++) {
                const angle = (i / pointCount) * Math.PI * 2;

                // Map 0–1 random into radius variation
                const offset = (rands[i] - 0.25) * 1; // -1 to 1
                const radius = baseRadius + offset * variance;

                const px = Math.cos(angle) * radius;
                const py = Math.sin(angle) * radius;

                if (i === 0) ctx.moveTo(px, py);
                else ctx.lineTo(px, py);
            }

            ctx.closePath();
            ctx.stroke();
        });
    }

    //got so lazy that i stole the hornet rendering code from floof
    function drawHornet(ctx, x, y, r, t, faction) {
        const s = r;
        const wiggle = Math.sin(t * 5) * 0.025;
        const wing = Math.sin(t * 12) * 0.077;
        const color =
            faction === 1 || faction === "PLAYER" || faction === "player"
                ? colors.playerYellow
                : colors.hornet;
        withTransform(ctx, x, y, s, () => {
            ctx.lineJoin = "round";
            ctx.lineCap = "round";

            // Base styles
            const hornetFill = F(color);
            const stinger = F(colors.stingerBlack);

            ctx.lineWidth = 0.15;
            ctx.fillStyle = stinger;
            ctx.strokeStyle = stinger;

            ctx.beginPath();
            ctx.moveTo(-1.55, wiggle);
            ctx.lineTo(-0.25, -0.4);
            ctx.lineTo(-0.25, 0.4);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            ctx.lineWidth = 0.17;
            ctx.fillStyle = hornetFill;
            ctx.strokeStyle = FB(hornetFill, "#000000", 0.15);

            ctx.beginPath();
            ctx.ellipse(0, 0, 1, 0.667, 0, 0, TAU);
            ctx.fill();
            ctx.stroke();

            ctx.save();
            ctx.beginPath();
            ctx.ellipse(0, 0, 1, 0.667, 0, 0, TAU);
            ctx.clip();

            ctx.fillStyle = stinger;
            ctx.beginPath();
            ctx.rect(-1.0, -1, 0.334, 2);
            ctx.rect(-0.334, -1, 0.334, 2);
            ctx.rect(0.334, -1, 0.334, 2);
            ctx.fill();

            ctx.restore();

            ctx.lineWidth = 0.10;
            ctx.fillStyle = hornetFill;
            ctx.strokeStyle = FB(hornetFill, "#000000", 0.15);
            ctx.beginPath();
            ctx.ellipse(0, 0, 1, 0.667, 0, 0, TAU);
            ctx.stroke();

            ctx.fillStyle = F("#ffffff");
            ctx.globalAlpha = 0.2;
            ctx.save();
            ctx.rotate(wing - 0.2);
            ctx.translate(0, 0.3);

            ctx.beginPath();
            ctx.ellipse(-0.92 / 2, 0, 0.92, 0.35, 0, 0, TAU);
            ctx.fill();
            ctx.restore();

            ctx.save();
            ctx.rotate(-wing + 0.2);
            ctx.translate(0, -0.3);
            ctx.beginPath();
            ctx.ellipse(-0.92 / 2, 0, 0.92, 0.35, 0, 0, TAU);
            ctx.fill();
            ctx.restore();

            ctx.globalAlpha = 1;

            //antennae
            ctx.lineWidth = 0.10;
            ctx.fillStyle = stinger;
            ctx.strokeStyle = stinger;

            ctx.beginPath();

            // upper curve
            ctx.moveTo(0.85, 0.16);
            ctx.quadraticCurveTo(1.36, 0.18, 1.68, 0.49 + wiggle);
            ctx.quadraticCurveTo(1.26, 0.30, 0.85, 0.16);

            // lower curve (mirrored)
            ctx.moveTo(0.85, -0.16);
            ctx.quadraticCurveTo(1.36, -0.18, 1.68, -0.49 - wiggle);
            ctx.quadraticCurveTo(1.26, -0.30, 0.85, -0.16);

            ctx.closePath();
            ctx.fill();
            ctx.stroke();
        });
    }

    function drawYellowjacket(ctx, x, y, r, t) {
        const s = r;
        const wiggle = Math.sin(t * 5) * 0.025;
        const wing = Math.sin(t * 12) * 0.077;
        const color = colors.orange;
        withTransform(ctx, x, y, s, () => {
            ctx.lineJoin = "round";
            ctx.lineCap = "round";

            // Base styles
            const hornetFill = F(color);
            const stinger = F(colors.stingerBlack);

            ctx.lineWidth = 0.25;
            ctx.fillStyle = stinger;
            ctx.strokeStyle = stinger;

            ctx.beginPath();
            ctx.moveTo(-1.55, wiggle);
            ctx.lineTo(-0.25, -0.4);
            ctx.lineTo(-0.25, 0.4);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            ctx.lineWidth = 0.27;
            ctx.fillStyle = hornetFill;
            ctx.strokeStyle = FB(hornetFill, "#000000", 0.15);

            ctx.beginPath();
            ctx.ellipse(0, 0, 1, 0.667, 0, 0, TAU);
            ctx.fill();
            ctx.stroke();

            ctx.save();
            ctx.beginPath();
            ctx.ellipse(0, 0, 1, 0.667, 0, 0, TAU);
            ctx.clip();

            ctx.fillStyle = stinger;
            ctx.beginPath();
            ctx.rect(-1.0, -1, 0.334, 2);
            ctx.rect(-0.334, -1, 0.334, 2);
            ctx.rect(0.334, -1, 0.334, 2);
            ctx.fill();

            ctx.restore();

            ctx.lineWidth = 0.20;
            ctx.fillStyle = hornetFill;
            ctx.strokeStyle = FB(hornetFill, "#000000", 0.15);
            ctx.beginPath();
            ctx.ellipse(0, 0, 1, 0.667, 0, 0, TAU);
            ctx.stroke();

            ctx.fillStyle = F("#ffffff");
            ctx.globalAlpha = 0.2;
            ctx.save();
            ctx.rotate(wing - 0.2);
            ctx.translate(0, 0.3);

            ctx.beginPath();
            ctx.ellipse(-0.92 / 2, 0, 0.92, 0.35, 0, 0, TAU);
            ctx.fill();
            ctx.restore();

            ctx.save();
            ctx.rotate(-wing + 0.2);
            ctx.translate(0, -0.3);
            ctx.beginPath();
            ctx.ellipse(-0.92 / 2, 0, 0.92, 0.35, 0, 0, TAU);
            ctx.fill();
            ctx.restore();

            ctx.globalAlpha = 1;

            //antennae
            ctx.lineWidth = 0.23;
            ctx.fillStyle = stinger;
            ctx.strokeStyle = stinger;

            ctx.beginPath();

            // upper curve
            ctx.moveTo(0.85, 0.16);
            ctx.quadraticCurveTo(1.36, 0.18, 1.68, 0.49 + wiggle);
            ctx.quadraticCurveTo(1.26, 0.30, 0.85, 0.16);

            // lower curve (mirrored)
            ctx.moveTo(0.85, -0.16);
            ctx.quadraticCurveTo(1.36, -0.18, 1.68, -0.49 - wiggle);
            ctx.quadraticCurveTo(1.26, -0.30, 0.85, -0.16);

            ctx.closePath();
            ctx.fill();
            ctx.stroke();
        });
    }

    function drawHornetMiner(ctx, x, y, r, t) {
        const s = r;
        const wiggle = Math.sin(t * 5) * 0.025;
        const wing = Math.sin(t * 12) * 0.077;
        const color = colors.hornet;
        withTransform(ctx, x, y, s, () => {
            ctx.lineJoin = "round";
            ctx.lineCap = "round";

            // Base styles
            const hornetFill = F(color);
            const stinger = F(colors.stingerBlack);

            ctx.lineWidth = 0.15;
            ctx.fillStyle = stinger;
            ctx.strokeStyle = stinger;

            ctx.beginPath();
            ctx.moveTo(-1.55, wiggle);
            ctx.lineTo(-0.25, -0.4);
            ctx.lineTo(-0.25, 0.4);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            ctx.lineWidth = 0.17;
            ctx.fillStyle = hornetFill;
            ctx.strokeStyle = FB(hornetFill, "#000000", 0.15);

            ctx.beginPath();
            ctx.ellipse(0, 0, 1, 0.667, 0, 0, TAU);
            ctx.fill();
            ctx.stroke();

            ctx.save();
            ctx.beginPath();
            ctx.ellipse(0, 0, 1, 0.667, 0, 0, TAU);
            ctx.clip();

            ctx.fillStyle = stinger;
            ctx.beginPath();
            ctx.rect(-1.0, -1, 0.334, 2);
            ctx.rect(-0.334, -1, 0.334, 2);
            ctx.rect(0.334, -1, 0.334, 2);
            ctx.fill();

            ctx.restore();

            ctx.lineWidth = 0.10;
            ctx.fillStyle = hornetFill;
            ctx.strokeStyle = FB(hornetFill, "#000000", 0.15);
            ctx.beginPath();
            ctx.ellipse(0, 0, 1, 0.667, 0, 0, TAU);
            ctx.stroke();

            ctx.fillStyle = F("#ffffff");
            ctx.globalAlpha = 0.2;
            ctx.save();
            ctx.rotate(wing - 0.2);
            ctx.translate(0, 0.3);

            ctx.beginPath();
            ctx.ellipse(-0.92 / 2, 0, 0.92, 0.35, 0, 0, TAU);
            ctx.fill();
            ctx.restore();

            ctx.save();
            ctx.rotate(-wing + 0.2);
            ctx.translate(0, -0.3);
            ctx.beginPath();
            ctx.ellipse(-0.92 / 2, 0, 0.92, 0.35, 0, 0, TAU);
            ctx.fill();
            ctx.restore();

            ctx.globalAlpha = 1;

            //antennae
            ctx.lineWidth = 0.10;
            ctx.fillStyle = stinger;
            ctx.strokeStyle = stinger;

            ctx.beginPath();

            // upper curve
            ctx.moveTo(0.85, 0.16);
            ctx.quadraticCurveTo(1.36, 0.18, 1.68, 0.49 + wiggle);
            ctx.quadraticCurveTo(1.26, 0.30, 0.85, 0.16);

            // lower curve (mirrored)
            ctx.moveTo(0.85, -0.16);
            ctx.quadraticCurveTo(1.36, -0.18, 1.68, -0.49 - wiggle);
            ctx.quadraticCurveTo(1.26, -0.30, 0.85, -0.16);

            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = F(colors.playerYellow);
            ctx.strokeStyle = FB(colors.playerYellow, "#000000", 0.15);
            ctx.lineWidth = 0.05;
            ctx.beginPath();
            ctx.ellipse(0.51, 0, 0.5, 0.4, 0, 0, TAU);
            ctx.fill();
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(0.3, 0, 0.59, 0, TAU);
            ctx.fill();
            ctx.stroke();
            ctx.beginPath();
            ctx.fillStyle = F(colors.bubbleGrey);
            ctx.beginPath();
            ctx.ellipse(0.87, 0, 0.1, 0.15, 0, 0, TAU);
            ctx.fill();
            ctx.stroke();
        });
    }

    function drawWasp(ctx, x, y, r, t) {
        const s = r;
        const wiggle = Math.sin(t * 5) * 0.025;
        const wing = Math.sin(t * 12) * 0.077;

        withTransform(ctx, x, y, s, () => {
            ctx.lineJoin = "round";
            ctx.lineCap = "round";

            // Base styles
            const hornetFill = F(colors.wasp);
            const stinger = F(colors.stingerBlack);

            ctx.lineWidth = 0.15;
            ctx.fillStyle = stinger;
            ctx.strokeStyle = stinger;

            ctx.beginPath();
            ctx.moveTo(-1.55, wiggle);
            ctx.lineTo(-0.25, -0.54);
            ctx.lineTo(-0.25, 0.54);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            ctx.lineWidth = 0.17;
            ctx.fillStyle = hornetFill;
            ctx.strokeStyle = FB(colors.wasp, "#000000", 0.15);

            ctx.beginPath();
            ctx.ellipse(0, 0, 1, 0.667, 0, 0, TAU);
            ctx.fill();
            ctx.stroke();

            ctx.save();
            ctx.beginPath();
            ctx.ellipse(0, 0, 1, 0.667, 0, 0, TAU);
            ctx.clip();
            ctx.fillStyle = ctx.strokeStyle = stinger;
            ctx.lineWidth = 0.58;
            ctx.beginPath();
            ctx.arc(3.53, 0, 4, 0, TAU);
            ctx.stroke();
            ctx.lineWidth = 0.28;
            ctx.beginPath();
            ctx.arc(4.25, 0, 4, 0, TAU);
            ctx.stroke();

            ctx.restore();

            ctx.lineWidth = 0.10;
            ctx.fillStyle = hornetFill;
            ctx.strokeStyle = FB(colors.wasp, "#000000", 0.15);
            ctx.beginPath();
            ctx.ellipse(0, 0, 1, 0.667, 0, 0, TAU);
            ctx.stroke();

            ctx.fillStyle = F("#ffffff");
            ctx.globalAlpha = 0.2;
            ctx.save();
            ctx.rotate(wing - 0.2);
            ctx.translate(0, 0.3);

            ctx.beginPath();
            ctx.ellipse(-0.92 / 2, 0, 0.92, 0.35, 0, 0, TAU);
            ctx.fill();
            ctx.restore();

            ctx.save();
            ctx.rotate(-wing + 0.2);
            ctx.translate(0, -0.3);
            ctx.beginPath();
            ctx.ellipse(-0.92 / 2, 0, 0.92, 0.35, 0, 0, TAU);
            ctx.fill();
            ctx.restore();

            ctx.globalAlpha = 1;

            //antennae
            ctx.lineWidth = 0.10;
            ctx.fillStyle = F(stinger);
            ctx.strokeStyle = F(stinger);

            ctx.beginPath();

            // upper curve
            ctx.moveTo(0.85, 0.16);
            ctx.quadraticCurveTo(1.36, 0.18, 1.78, 0.49 + wiggle);
            ctx.quadraticCurveTo(1.26, 0.30, 0.85, 0.16);

            ctx.moveTo(0.85, -0.16);
            ctx.quadraticCurveTo(1.36, -0.18, 1.78, -0.49 - wiggle);
            ctx.quadraticCurveTo(1.26, -0.30, 0.85, -0.16);

            ctx.closePath();
            ctx.fill();
            ctx.stroke();
        });
    }

    function drawHelWasp(ctx, x, y, r, t, rarity) {
        const s = r;
        const wiggle = Math.sin(t * 5) * 0.025;
        const wing = Math.sin(t * 12) * 0.077;
        const angle = 45 * (Math.PI / 180);
        const angleB = 160 * (Math.PI / 180);

        withTransform(ctx, x, y, s, () => {
            ctx.lineJoin = "round";
            ctx.lineCap = "round";

            // Base styles
            const hornetFill = F(colors.hellMobColor);
            const stinger = F(colors.stingerBlack);

            const tendrilCount = 2 + rarity;
            const baseX = 0.25;
            const baseY = 0;

            ctx.save();
            ctx.globalAlpha = 1;
            ctx.strokeStyle = colors.starfish;
            ctx.lineWidth = 0.145;
            ctx.lineCap = "round";

            for (let i = 0; i < tendrilCount; i++) {
                const phase = i * 1.9;
                const len = 0.9 + i * 0.15;

                const spread = (i - (tendrilCount - 1) / 2) * 0.22;

                const startX = baseX;
                const startY = baseY + spread / 2.75;

                ctx.beginPath();

                let x = startX;
                let y = startY;

                ctx.moveTo(x, y);

                for (let j = 1; j <= 6; j++) {
                    const t2 = t * 6;

                    const wig =
                        Math.sin(t2 + phase + j * 0.8) * 0.12 +
                        Math.cos(t2 * 0.7 + phase) * 0.09;

                    x += 0.18 + i * 0.01; // slight divergence per tendril
                    y += wig * (j / 6) + (i - 2) * 0.005; // subtle fan-out bias

                    ctx.lineTo(x, y);
                }

                ctx.stroke();
            }

            ctx.restore();

            ctx.lineWidth = 0.15;
            ctx.fillStyle = stinger;
            ctx.strokeStyle = stinger;

            ctx.beginPath();
            ctx.moveTo(-1.55, wiggle);
            ctx.lineTo(-0.25, -0.54);
            ctx.lineTo(-0.25, 0.54);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            ctx.lineWidth = 0.17;
            ctx.fillStyle = hornetFill;
            ctx.strokeStyle = FB(colors.hellMobColor, "#000000", 0.15);

            ctx.beginPath();
            ctx.ellipse(0, 0, 1, 0.667, 0, angle, -angle);
            ctx.arc(1.765, 0, 1.15, -angleB, angleB, true);
            ctx.fill();

            ctx.save();
            ctx.beginPath();
            ctx.ellipse(0, 0, 1, 0.667, 0, 0, TAU);
            ctx.clip();
            ctx.fillStyle = ctx.strokeStyle = stinger;
            ctx.lineWidth = 0.58;
            ctx.beginPath();
            ctx.arc(3.53, 0, 4, 0, TAU);
            ctx.stroke();
            ctx.lineWidth = 0.28;
            ctx.beginPath();
            ctx.arc(4.25, 0, 4, 0, TAU);
            ctx.stroke();

            ctx.restore();

            ctx.lineWidth = 0.17;
            ctx.fillStyle = hornetFill;
            ctx.strokeStyle = FB(colors.hellMobColor, "#000000", 0.15);
            ctx.beginPath();
            ctx.ellipse(0, 0, 1, 0.667, 0, angle, -angle);
            ctx.arc(1.765, 0, 1.15, -angleB, angleB, true);
            ctx.closePath();
            ctx.stroke();

            ctx.fillStyle = F("#ffffff");
            ctx.globalAlpha = 0.2;
            ctx.save();
            ctx.rotate(wing - 0.2);
            ctx.translate(0, 0.3);

            ctx.beginPath();
            ctx.ellipse(-0.92 / 2, 0, 0.92, 0.35, 0, 0, TAU);
            ctx.fill();
            ctx.restore();

            ctx.save();
            ctx.rotate(-wing + 0.2);
            ctx.translate(0, -0.3);
            ctx.beginPath();
            ctx.ellipse(-0.92 / 2, 0, 0.92, 0.35, 0, 0, TAU);
            ctx.fill();
            ctx.restore();

            ctx.globalAlpha = 1;
        });
    }

    function drawRoach(ctx, x, y, r, t) {
        const s = r;
        const wiggle = Math.sin(t * 5) * 0.025;
        const wing = Math.sin(t * 12) * 0.077;
        const angle = 45 * (Math.PI / 180);
        const angleB = 160 * (Math.PI / 180);

        withTransform(ctx, x, y, s, () => {
            ctx.lineJoin = "round";
            ctx.lineCap = "round";

            ctx.lineWidth = 0.17;

            ctx.fillStyle = F(colors.roachHead);
            ctx.strokeStyle = FB(colors.roachHead, "#000000", 0.15);
            ctx.beginPath();
            ctx.arc(.57, 0, 0.45, 0, TAU);
            ctx.fill();
            ctx.stroke();

            // Base styles
            const hornetFill = F(colors.roach);
            const stinger = F(colors.stingerBlack);

            ctx.fillStyle = hornetFill;
            ctx.strokeStyle = FB(colors.roach, "#000000", 0.15);

            ctx.beginPath();
            ctx.ellipse(0, 0, 1, 0.667, 0, angle, -angle);
            ctx.arc(1.765, 0, 1.15, -angleB, angleB, true);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(0.6, 0);
            ctx.lineTo(-0.9, 0);
            ctx.stroke();

            //antennae
            ctx.lineWidth = 0.10;
            ctx.fillStyle = stinger;
            ctx.strokeStyle = stinger;

            ctx.beginPath();

            // upper curve
            ctx.moveTo(0.85, 0.16);
            ctx.quadraticCurveTo(1.36, 0.18, 1.68, 0.49 + wiggle);
            ctx.quadraticCurveTo(1.26, 0.30, 0.85, 0.16);

            // lower curve (mirrored)
            ctx.moveTo(0.85, -0.16);
            ctx.quadraticCurveTo(1.36, -0.18, 1.68, -0.49 - wiggle);
            ctx.quadraticCurveTo(1.26, -0.30, 0.85, -0.16);

            ctx.closePath();
            ctx.fill();
            ctx.stroke();
        });
    }

    function drawMechaWasp(ctx, x, y, r, t) {
        const s = r;
        const wiggle = Math.sin(t * 5) * 0.025;
        const wing = Math.sin(t * 12) * 0.077;

        withTransform(ctx, x, y, s, () => {
            ctx.lineJoin = "round";
            ctx.lineCap = "round";

            // Base styles
            const hornetFill = F(colors.mecha);
            const stinger = F(colors.wasp);

            ctx.lineWidth = 0.15;
            ctx.fillStyle = stinger;
            ctx.strokeStyle = stinger;

            ctx.beginPath();
            ctx.moveTo(-1.55, wiggle);
            ctx.lineTo(-0.25, -0.54);
            ctx.lineTo(-0.25, 0.54);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            ctx.lineWidth = 0.17;
            ctx.fillStyle = hornetFill;
            ctx.strokeStyle = FB(colors.mecha, "#000000", 0.15);

            ctx.beginPath();
            drawPolygon(ctx, 0, 0, 16, 1, 0, 1, 2 / 3);
            ctx.fill();
            ctx.stroke();

            ctx.save();
            ctx.beginPath();
            drawPolygon(ctx, 0, 0, 16, 1, 0, 1, 2 / 3);
            ctx.clip();
            ctx.fillStyle = ctx.strokeStyle = stinger;
            ctx.lineWidth = 0.58;
            ctx.beginPath();
            ctx.arc(3.53, 0, 4, 0, TAU);
            ctx.stroke();
            ctx.lineWidth = 0.28;
            ctx.beginPath();
            ctx.arc(4.25, 0, 4, 0, TAU);
            ctx.stroke();

            ctx.restore();

            ctx.lineWidth = 0.10;
            ctx.fillStyle = hornetFill;
            ctx.strokeStyle = FB(colors.mecha, "#000000", 0.15);
            ctx.beginPath();
            drawPolygon(ctx, 0, 0, 16, 1, 0, 1, 2 / 3);
            ctx.stroke();

            ctx.fillStyle = F("#ffffff");
            ctx.globalAlpha = 0.2;
            ctx.save();
            ctx.rotate(wing - 0.2);
            ctx.translate(0, 0.3);

            ctx.beginPath();
            ctx.ellipse(-0.92 / 2, 0, 0.92, 0.35, 0, 0, TAU);
            ctx.fill();
            ctx.restore();

            ctx.save();
            ctx.rotate(-wing + 0.2);
            ctx.translate(0, -0.3);
            ctx.beginPath();
            ctx.ellipse(-0.92 / 2, 0, 0.92, 0.35, 0, 0, TAU);
            ctx.fill();
            ctx.restore();

            ctx.globalAlpha = 1;

            //antennae
            ctx.lineWidth = 0.10;
            ctx.fillStyle = F(colors.wasp);
            ctx.strokeStyle = F(colors.darkGray);

            ctx.beginPath();

            ctx.moveTo(0.85, 0.16);
            ctx.lineTo(1.315, 0.325 + (wiggle / 2));
            ctx.lineTo(1.78, 0.59 + wiggle);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            ctx.moveTo(0.85, -0.16);
            ctx.lineTo(1.315, -0.325 - (wiggle / 2));
            ctx.lineTo(1.78, -0.59 - wiggle);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

        });
    }

    function drawBee(ctx, x, y, r, t) {
        const s = r;
        const wiggle = Math.sin(t * 5) * 0.025;
        const wing = Math.sin(t * 12) * 0.077;

        withTransform(ctx, x, y, s, () => {
            const hornetFill = F(colors.beeYellow);
            const stinger = F(colors.stingerBlack);

            ctx.lineWidth = 0.175;
            ctx.fillStyle = stinger;
            ctx.strokeStyle = stinger;

            ctx.beginPath();
            ctx.moveTo(-1.287, wiggle);
            ctx.lineTo(-0.25, -0.4);
            ctx.lineTo(-0.25, 0.4);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            ctx.lineWidth = 0.17;
            ctx.fillStyle = hornetFill;
            ctx.strokeStyle = FB(colors.beeYellow, "#000000", 0.15);

            ctx.beginPath();
            ctx.ellipse(0, 0, 1, 0.667, 0, 0, TAU);
            ctx.fill();
            ctx.stroke();

            ctx.save();
            ctx.beginPath();
            ctx.ellipse(0, 0, 1, 0.667, 0, 0, TAU);
            ctx.clip();

            ctx.fillStyle = stinger;
            ctx.beginPath();
            ctx.rect(-1.0, -1, 0.334, 2);
            ctx.rect(-0.334, -1, 0.334, 2);
            ctx.rect(0.334, -1, 0.334, 2);
            ctx.fill();

            ctx.restore();

            ctx.lineWidth = 0.10;
            ctx.fillStyle = hornetFill;
            ctx.strokeStyle = FB(colors.beeYellow, "#000000", 0.15);
            ctx.beginPath();
            ctx.ellipse(0, 0, 1, 0.667, 0, 0, TAU);
            ctx.stroke();

            ctx.fillStyle = F("#ffffff");
            ctx.globalAlpha = 0.2;
            ctx.save();
            ctx.rotate(wing - 0.2);
            ctx.translate(0, 0.3);

            ctx.beginPath();
            ctx.ellipse(-0.92 / 2, 0, 0.92, 0.35, 0, 0, TAU);
            ctx.fill();
            ctx.restore();

            ctx.save();
            ctx.rotate(-wing + 0.2);
            ctx.translate(0, -0.3);
            ctx.beginPath();
            ctx.ellipse(-0.92 / 2, 0, 0.92, 0.35, 0, 0, TAU);
            ctx.fill();
            ctx.restore();

            ctx.globalAlpha = 1;

            //antennae
            ctx.lineWidth = 0.12;
            ctx.fillStyle = stinger;
            ctx.strokeStyle = stinger;

            ctx.beginPath();
            ctx.moveTo(0.9, 0.19);
            ctx.quadraticCurveTo(1.12, 0.19, 1.35, 0.43 + wiggle);
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(1.35, 0.43 + wiggle, 0.15, 0, TAU);
            ctx.fill();

            ctx.beginPath();
            ctx.moveTo(0.9, -0.19);
            ctx.quadraticCurveTo(1.12, -0.19, 1.35, -0.43 - wiggle);
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(1.35, -0.43 - wiggle, 0.15, 0, TAU);
            ctx.fill();
        });
    }

    function drawBeeQueen(ctx, x, y, r, t) {
        const s = r;
        const wiggle = Math.sin(t * 5) * 0.025;
        const wing = Math.sin(t * 12) * 0.077;

        withTransform(ctx, x, y, s, () => {
            const hornetFill = F(colors.beeYellow);
            const stinger = F(colors.stingerBlack);
            const lw = 0.09987543210;

            ctx.lineWidth = lw * 1.5;
            ctx.fillStyle = stinger;
            ctx.strokeStyle = stinger;

            ctx.beginPath();
            ctx.moveTo(-1.287, wiggle);
            ctx.lineTo(-0.25, -0.4);
            ctx.lineTo(-0.25, 0.4);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            ctx.lineWidth = lw;
            ctx.fillStyle = hornetFill;
            ctx.strokeStyle = FB(colors.beeYellow, "#000000", 0.15);

            ctx.beginPath();
            ctx.ellipse(0, 0, 1, 0.667, 0, 0, TAU);
            ctx.fill();
            ctx.stroke();

            ctx.save();
            ctx.beginPath();
            ctx.ellipse(0, 0, 1, 0.667, 0, 0, TAU);
            ctx.clip();

            ctx.fillStyle = stinger;
            ctx.beginPath();
            ctx.rect(-1.0, -1, 0.334, 2);
            ctx.rect(-0.334, -1, 0.334, 2);
            ctx.rect(0.334, -1, 0.334, 2);
            ctx.fill();

            ctx.restore();

            ctx.lineWidth = lw;
            ctx.fillStyle = hornetFill;
            ctx.strokeStyle = FB(colors.beeYellow, "#000000", 0.15);
            ctx.beginPath();
            ctx.ellipse(0, 0, 1, 0.667, 0, 0, TAU);
            ctx.stroke();

            ctx.fillStyle = F("#ffffff");
            ctx.globalAlpha = 0.2;
            ctx.save();
            ctx.rotate(wing - 0.2);
            ctx.translate(0, 0.3);

            ctx.beginPath();
            ctx.ellipse(-0.92 / 2, 0, 0.92, 0.35, 0, 0, TAU);
            ctx.fill();
            ctx.restore();

            ctx.save();
            ctx.rotate(-wing + 0.2);
            ctx.translate(0, -0.3);
            ctx.beginPath();
            ctx.ellipse(-0.92 / 2, 0, 0.92, 0.35, 0, 0, TAU);
            ctx.fill();
            ctx.restore();

            ctx.globalAlpha = 1;

            ctx.save();

            ctx.fillStyle = F(colors.cumWhite);
            ctx.strokeStyle = FB(colors.cumWhite, "#000000", 0.1);
            ctx.lineWidth = lw * 0.8;

            ctx.beginPath();

            const fuzzRadiusX = -0.1;
            const fuzzRadiusY = 0.55;
            const scallops = 10;

            for (let i = 0; i <= scallops; i++) {
                const a = -Math.PI / 2 + (i / scallops) * Math.PI;
                const xOff = Math.cos(a) * fuzzRadiusX * 0.9 + 0.35;
                const yOff = Math.sin(a) * fuzzRadiusY * 0.9;

                const puff = 0.12 + Math.sin(i * 3) * 0.02; // tiny variation
                ctx.moveTo(xOff + puff, yOff);
                ctx.arc(xOff, yOff, puff, 0, TAU);
            }

            ctx.fill();
            ctx.stroke();

            ctx.restore();

            //antennae
            ctx.lineWidth = 0.12;
            ctx.fillStyle = stinger;
            ctx.strokeStyle = stinger;

            ctx.beginPath();
            ctx.moveTo(0.9, 0.19);
            ctx.quadraticCurveTo(1.12, 0.19, 1.35, 0.43 + wiggle);
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(1.35, 0.43 + wiggle, 0.15, 0, TAU);
            ctx.fill();

            ctx.beginPath();
            ctx.moveTo(0.9, -0.19);
            ctx.quadraticCurveTo(1.12, -0.19, 1.35, -0.43 - wiggle);
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(1.35, -0.43 - wiggle, 0.15, 0, TAU);
            ctx.fill();
        });
    }

    function drawBumblebee(ctx, x, y, r, t) {
        const s = r;
        const wiggle = Math.sin(t * 5) * 0.025;
        const wing = Math.sin(t * 12) * 0.077;

        withTransform(ctx, x, y, s, () => {
            const hornetFill = F(colors.honeyGold);
            const stinger = F(colors.stingerBlack);

            ctx.lineWidth = 0.175;
            ctx.fillStyle = stinger;
            ctx.strokeStyle = stinger;

            ctx.beginPath();
            ctx.moveTo(-1.287, wiggle);
            ctx.lineTo(-0.25, -0.4);
            ctx.lineTo(-0.25, 0.4);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            ctx.lineWidth = 0.17;
            ctx.fillStyle = hornetFill;
            ctx.strokeStyle = FB(colors.honeyGold, "#000000", 0.15);

            ctx.beginPath();
            ctx.ellipse(0, 0, 1, 0.767, 0, 0, TAU);
            ctx.fill();
            ctx.stroke();

            ctx.save();
            ctx.beginPath();
            ctx.ellipse(0, 0, 1, 0.767, 0, 0, TAU);
            ctx.clip();

            ctx.fillStyle = stinger;
            ctx.beginPath();
            ctx.rect(0.667, -1, 0.334, 2);
            ctx.rect(-0.667, -1, 0.334, 2);
            ctx.rect(0, -1, 0.334, 2);
            ctx.fill();

            ctx.fillStyle = F(colors.cumWhite);
            ctx.beginPath();
            ctx.rect(-1, -1, 0.334, 2);
            ctx.fill();

            ctx.restore();

            ctx.lineWidth = 0.10;
            ctx.fillStyle = hornetFill;
            ctx.strokeStyle = FB(colors.honeyGold, "#000000", 0.15);
            ctx.beginPath();
            ctx.ellipse(0, 0, 1, 0.767, 0, 0, TAU);
            ctx.stroke();

            ctx.fillStyle = F("#ffffff");
            ctx.globalAlpha = 0.2;
            ctx.save();
            ctx.rotate(wing - 0.2);
            ctx.translate(0, 0.3);

            ctx.beginPath();
            ctx.ellipse(-0.92 / 2, 0, 0.92, 0.35, 0, 0, TAU);
            ctx.fill();
            ctx.restore();

            ctx.save();
            ctx.rotate(-wing + 0.2);
            ctx.translate(0, -0.3);
            ctx.beginPath();
            ctx.ellipse(-0.92 / 2, 0, 0.92, 0.35, 0, 0, TAU);
            ctx.fill();
            ctx.restore();

            ctx.globalAlpha = 1;

            //antennae
            ctx.lineWidth = 0.12;
            ctx.fillStyle = stinger;
            ctx.strokeStyle = stinger;

            ctx.beginPath();
            ctx.moveTo(0.9, 0.19);
            ctx.quadraticCurveTo(1.12, 0.19, 1.35, 0.43 + wiggle);
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(1.35, 0.43 + wiggle, 0.15, 0, TAU);
            ctx.fill();

            ctx.beginPath();
            ctx.moveTo(0.9, -0.19);
            ctx.quadraticCurveTo(1.12, -0.19, 1.35, -0.43 - wiggle);
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(1.35, -0.43 - wiggle, 0.15, 0, TAU);
            ctx.fill();
        });
    }

    function drawScorpion(ctx, x, y, r, t) {
        withTransform(ctx, x, y, r, () => {
            const DEG_TO_RAD = Math.PI / 180;
            const S = 1 / 50;

            const ngpo = Math.sin(t * 5) * 6;

            ctx.save();
            ctx.scale(S, S);
            ctx.translate(4.5, 0);

            // ---------- legs ----------
            ctx.lineWidth = 7.5;
            ctx.lineCap = "round";
            ctx.strokeStyle = F(colors.darkGray);

            const SWING_AMPLITUDE = 5.92;
            const SWING_SPEED = 3;
            const ROTATION_MULT = 1.2;

            const swingyNgpoA = SWING_AMPLITUDE * Math.sin(Math.sin(t * SWING_SPEED));
            const swingyNgpoB = SWING_AMPLITUDE * Math.sin(Math.sin(t * SWING_SPEED + 2));
            const swingyNgpoC = SWING_AMPLITUDE * Math.sin(Math.sin(t * SWING_SPEED + 4));
            const swingyNgpoD = SWING_AMPLITUDE * Math.sin(Math.sin(t * SWING_SPEED + 6));

            const legScale = 0.40;

            function drawLeg(rotDeg, sx, sy, cx, cy, ex, ey) {
                ctx.save();
                ctx.rotate(rotDeg * DEG_TO_RAD);
                ctx.beginPath();
                ctx.moveTo(sx * legScale, sy * legScale);
                ctx.quadraticCurveTo(cx * legScale, cy * legScale, ex * legScale, ey * legScale);
                ctx.stroke();
                ctx.restore();
            }

            drawLeg(swingyNgpoA * ROTATION_MULT - 5, 85 * 0.95, 53 * 1.4, 40, 0, -9, 0);
            drawLeg(swingyNgpoA * ROTATION_MULT - 5, 85 * 0.95, -53 * 1.4, 40, 0, -9, 0);

            drawLeg(swingyNgpoB * ROTATION_MULT + 40, -80 * 1.2, -53 * 1.08, -30, 0, 0, 0);
            drawLeg(swingyNgpoC * ROTATION_MULT - 50, 80 * 1.2, -53 * 1.08, 30, 0, 0, 0);

            drawLeg(swingyNgpoB * ROTATION_MULT + 40, 80 * 1.2, 53 * 1.08, 30, 0, 0, 0);
            drawLeg(swingyNgpoC * ROTATION_MULT - 50, -80 * 1.2, 53 * 1.08, -30, 0, 0, 0);

            drawLeg(swingyNgpoD * ROTATION_MULT - 5, -85 * 0.95, 53 * 1.4, -40, 0, 9, 0);
            drawLeg(swingyNgpoD * ROTATION_MULT - 5, -85 * 0.95, -53 * 1.4, -40, 0, 9, 0);

            // ---------- pincers ----------
            const cp1x = 35;
            const cp1y = 9.5;
            const cp2x = 25;
            const cp2y = -3;

            ctx.save();
            ctx.scale(0.75, 0.55);
            ctx.translate(-12, 0);

            function drawPincer(y, rotDeg, flip) {
                ctx.save();
                ctx.translate(35, y);
                ctx.rotate(rotDeg * DEG_TO_RAD);

                ctx.strokeStyle = F(colors.darkGray);
                ctx.fillStyle = F(colors.darkGray);

                ctx.beginPath();
                ctx.moveTo(0, 0);
                ctx.quadraticCurveTo(cp1x, cp1y * flip, 50, -12.9 * flip);
                ctx.quadraticCurveTo(cp2x, cp2y * flip, 0, -15 * flip);
                ctx.closePath();
                ctx.fill();
                ctx.stroke();

                ctx.restore();
            }

            drawPincer(25, ngpo, 1);
            drawPincer(-25, -ngpo, -1);

            ctx.restore();

            // ---------- body ----------
            ctx.lineWidth = 7.5;
            ctx.strokeStyle = FB(colors.scorpionBrown, "#000000", 0.15);
            ctx.fillStyle = F(colors.scorpionBrown);

            ctx.beginPath();
            const points = [20, 33, 58, 63.5, 50];

            ctx.moveTo(0, points[1]);
            ctx.bezierCurveTo(points[2], points[0], points[2], -points[0], 0, -points[1]);
            ctx.bezierCurveTo(-points[3], -points[4], -points[3], points[4], 0, points[1]);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            // ---------- body stripes ----------
            ctx.beginPath();

            ctx.moveTo(20, 10);
            ctx.quadraticCurveTo(30, 0, 20, -10);

            ctx.moveTo(6, 15);
            ctx.quadraticCurveTo(9, 0, 6, -15);

            ctx.moveTo(-6, 20);
            ctx.quadraticCurveTo(-9, 0, -6, -20);

            ctx.moveTo(-20, 15);
            ctx.quadraticCurveTo(-23, 0, -20, -15);

            ctx.stroke();

            // ---------- tail ----------
            ctx.save();
            ctx.translate(-15, 0);

            ctx.lineWidth = 6.5;
            ctx.strokeStyle = FB(colors.scorpionBrown, "#000000", 0.15);
            ctx.fillStyle = F(colors.scorpionBrown);

            ctx.beginPath();
            ctx.moveTo(-22, 20 + ngpo / 5);
            ctx.quadraticCurveTo(5, ngpo / 5, -22, -20 + ngpo / 5);
            ctx.bezierCurveTo(-52, -20, -52, 20, -22, 20 + ngpo / 5);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(-22, 10 + ngpo / 5);
            ctx.quadraticCurveTo(-30, ngpo / 5, -22, -10 + ngpo / 5);

            ctx.moveTo(-32, 10 + ngpo / 5);
            ctx.quadraticCurveTo(-40, ngpo / 5, -32, -10 + ngpo / 5);

            ctx.stroke();

            // ---------- stinger ----------
            const missile = 10;
            const base1 = -12;
            const base2 = 1;

            ctx.lineWidth = 5;
            ctx.strokeStyle = F("#292929");
            ctx.fillStyle = F("#333333");

            ctx.beginPath();
            ctx.moveTo(base1, missile + ngpo / 5);
            ctx.lineTo(base1, -missile + ngpo / 5);
            ctx.lineTo(base2, ngpo / 5);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            ctx.restore();

            ctx.restore();
        });
    }

    function drawStorm(ctx, x, y, r, t) {
        withTransform(ctx, x, y, r, () => {
            const hex1 = F("#d5c7a6");
            const hex2 = FB("#d5c7a6", "#000000", 0.125);
            const hex3 = FB("#d5c7a6", "#000000", 0.25);
            ctx.lineWidth = 0.15;
            ctx.strokeStyle = ctx.fillStyle = hex1;
            ctx.save();
            ctx.rotate(t * 10);
            ctx.beginPath();
            for (let i = 0; i < 6; i++) {
                const a = Math.PI / 6 + i * (Math.PI * 2 / 6);
                const px = Math.cos(a) * 1;
                const py = Math.sin(a) * 1;
                if (i === 0) ctx.moveTo(px, py);
                else ctx.lineTo(px, py);
            }
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.restore();

            ctx.strokeStyle = ctx.fillStyle = hex2;
            ctx.save();
            ctx.rotate(t * -10);
            ctx.beginPath();
            for (let i = 0; i < 6; i++) {
                const a = Math.PI / 6 + i * (Math.PI * 2 / 6);
                const px = Math.cos(a) * .70;
                const py = Math.sin(a) * .70;
                if (i === 0) ctx.moveTo(px, py);
                else ctx.lineTo(px, py);
            }
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.restore();

            ctx.strokeStyle = ctx.fillStyle = hex3;
            ctx.save();
            ctx.rotate(t * 10);
            ctx.beginPath();
            for (let i = 0; i < 6; i++) {
                const a = Math.PI / 6 + i * (Math.PI * 2 / 6);
                const px = Math.cos(a) * .35;
                const py = Math.sin(a) * .35;
                if (i === 0) ctx.moveTo(px, py);
                else ctx.lineTo(px, py);
            }
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.restore();
        });
    }

    function drawGarbage(ctx, x, y, radius, r) {
        withTransform(ctx, x, y, radius, () => {
            ctx.strokeStyle = F("#202020");
            ctx.fillStyle = F("#292929");
            const xpos = [35, 15, -25, -41];
            const ypos = [29, 39, 45, 24];
            ctx.lineWidth = .092;
            ctx.beginPath();
            ctx.moveTo(0.9, 0);
            for (let i = 0; i < xpos.length; i++) {
                ctx.lineTo(xpos[i] * .02, ypos[i] * .02);
            }
            ctx.lineTo(-0.86, 0);
            for (let i = xpos.length - 1; i >= 0; i--) {
                ctx.lineTo(xpos[i] * .02, -ypos[i] * .02);
            }
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.beginPath();

            ctx.moveTo(0.7, 0.1675);
            ctx.quadraticCurveTo(0.88, 0, 0.7, -0.1675);
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(0.7, 0.1675);
            ctx.quadraticCurveTo(0.88, 0, 0.7, -0.1675);
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(0.86, 0.1);
            ctx.quadraticCurveTo(0.6, 0, 0.86, -0.1);
            ctx.lineTo(1.16, -0.2);
            ctx.lineTo(1.1 + (r[0] + 1) * 0.02, -0.14 + (r[1] + 1) * 0.02);
            ctx.lineTo(1.14 + (r[2] + 1) * 0.02, (r[0] + 1) * 0.02);
            ctx.lineTo(1.1 + (r[1] + 1) * 0.02, 0.14 + (r[2] + 1) * 0.02);
            ctx.lineTo(1.16, 0.2);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
        });
    }

    function drawLegs(ctx, t, w, h) {

        ctx.lineCap = "round";

        let swingyNgpoA = 5.92 * Math.sin(Math.sin(t * 3));
        let swingyNgpoB = 5.92 * Math.sin(Math.sin(t * 3 + 2));
        let swingyNgpoC = 5.92 * Math.sin(Math.sin(t * 3 + 4));
        let swingyNgpoD = 5.92 * Math.sin(Math.sin(t * 3 + 6));

        ctx.save();
        ctx.rotate((Math.PI / 180) * (swingyNgpoA * 1.2 - 5));
        ctx.beginPath();
        ctx.moveTo((85 * 0.95) * 0.02 * w, (53 * 1.4) * 0.02 * h);
        ctx.quadraticCurveTo(40 * 0.02 * w, 0, -9 * 0.02 * w, 0);
        ctx.stroke();
        ctx.restore();

        ctx.save();
        ctx.rotate((Math.PI / 180) * (swingyNgpoA * 1.2 - 5));
        ctx.beginPath();
        ctx.moveTo((85 * 0.95) * 0.02 * w, (-53 * 1.4) * 0.02 * h);
        ctx.quadraticCurveTo(40 * 0.02 * w, 0, -9 * 0.02 * w, 0);
        ctx.stroke();
        ctx.restore();

        ctx.save();
        ctx.rotate((Math.PI / 180) * (swingyNgpoB * 1.2 + 40));
        ctx.beginPath();
        ctx.moveTo((-80 * 1.2) * 0.02 * w, (-53 * 1.08) * 0.02 * h);
        ctx.quadraticCurveTo(-30 * 0.02 * w, 0, 0, 0);
        ctx.stroke();
        ctx.restore();

        ctx.save();
        ctx.rotate((Math.PI / 180) * (swingyNgpoC * 1.2 - 50));
        ctx.beginPath();
        ctx.moveTo((80 * 1.2) * 0.02 * w, (-53 * 1.08) * 0.02 * h);
        ctx.quadraticCurveTo(30 * 0.02 * w, 0, 0, 0);
        ctx.stroke();
        ctx.restore();

        ctx.save();
        ctx.rotate((Math.PI / 180) * (swingyNgpoB * 1.2 + 40));
        ctx.beginPath();
        ctx.moveTo((80 * 1.2) * 0.02 * w, (53 * 1.08) * 0.02 * h);
        ctx.quadraticCurveTo(30 * 0.02 * w, 0, 0, 0);
        ctx.stroke();
        ctx.restore();

        ctx.save();
        ctx.rotate((Math.PI / 180) * (swingyNgpoC * 1.2 - 50));
        ctx.beginPath();
        ctx.moveTo((-80 * 1.2) * 0.02 * w, (53 * 1.08) * 0.02 * h);
        ctx.quadraticCurveTo(-30 * 0.02 * w, 0, 0, 0);
        ctx.stroke();
        ctx.restore();

        ctx.save();
        ctx.rotate((Math.PI / 180) * (swingyNgpoD * 1.2 - 5));
        ctx.beginPath();
        ctx.moveTo((-85 * 0.95) * 0.02 * w, (53 * 1.4) * 0.02 * h);
        ctx.quadraticCurveTo(-40 * 0.02 * w, 0, 9 * 0.02 * w, 0);
        ctx.stroke();
        ctx.restore();

        ctx.save();
        ctx.rotate((Math.PI / 180) * (swingyNgpoD * 1.2 - 5));
        ctx.beginPath();
        ctx.moveTo((-85 * 0.95) * 0.02 * w, (-53 * 1.4) * 0.02 * h);
        ctx.quadraticCurveTo(-40 * 0.02 * w, 0, 9 * 0.02 * w, 0);
        ctx.stroke();
        ctx.restore();
    }

    function drawSpider(ctx, x, y, r, t) {
        withTransform(ctx, x, y, r, () => {
            ctx.lineWidth = 0.29;

            ctx.lineCap = "round";
            ctx.strokeStyle = F(colors.darkGray);

            let swingyNgpoA = 5.92 * Math.sin(Math.sin(t * 3));
            let swingyNgpoB = 5.92 * Math.sin(Math.sin(t * 3 + 2));
            let swingyNgpoC = 5.92 * Math.sin(Math.sin(t * 3 + 4));
            let swingyNgpoD = 5.92 * Math.sin(Math.sin(t * 3 + 6));

            ctx.save();
            ctx.rotate((Math.PI / 180) * (swingyNgpoA * 1.2 - 5));
            ctx.beginPath();
            ctx.moveTo((85 * 0.95) * 0.02, (53 * 1.4) * 0.02);
            ctx.quadraticCurveTo(40 * 0.02, 0, -9 * 0.02, 0);
            ctx.stroke();
            ctx.restore();

            ctx.save();
            ctx.rotate((Math.PI / 180) * (swingyNgpoA * 1.2 - 5));
            ctx.beginPath();
            ctx.moveTo((85 * 0.95) * 0.02, (-53 * 1.4) * 0.02);
            ctx.quadraticCurveTo(40 * 0.02, 0, -9 * 0.02, 0);
            ctx.stroke();
            ctx.restore();

            ctx.save();
            ctx.rotate((Math.PI / 180) * (swingyNgpoB * 1.2 + 40));
            ctx.beginPath();
            ctx.moveTo((-80 * 1.2) * 0.02, (-53 * 1.08) * 0.02);
            ctx.quadraticCurveTo(-30 * 0.02, 0, 0, 0);
            ctx.stroke();
            ctx.restore();

            ctx.save();
            ctx.rotate((Math.PI / 180) * (swingyNgpoC * 1.2 - 50));
            ctx.beginPath();
            ctx.moveTo((80 * 1.2) * 0.02, (-53 * 1.08) * 0.02);
            ctx.quadraticCurveTo(30 * 0.02, 0, 0, 0);
            ctx.stroke();
            ctx.restore();

            ctx.save();
            ctx.rotate((Math.PI / 180) * (swingyNgpoB * 1.2 + 40));
            ctx.beginPath();
            ctx.moveTo((80 * 1.2) * 0.02, (53 * 1.08) * 0.02);
            ctx.quadraticCurveTo(30 * 0.02, 0, 0, 0);
            ctx.stroke();
            ctx.restore();

            ctx.save();
            ctx.rotate((Math.PI / 180) * (swingyNgpoC * 1.2 - 50));
            ctx.beginPath();
            ctx.moveTo((-80 * 1.2) * 0.02, (53 * 1.08) * 0.02);
            ctx.quadraticCurveTo(-30 * 0.02, 0, 0, 0);
            ctx.stroke();
            ctx.restore();

            ctx.save();
            ctx.rotate((Math.PI / 180) * (swingyNgpoD * 1.2 - 5));
            ctx.beginPath();
            ctx.moveTo((-85 * 0.95) * 0.02, (53 * 1.4) * 0.02);
            ctx.quadraticCurveTo(-40 * 0.02, 0, 9 * 0.02, 0);
            ctx.stroke();
            ctx.restore();

            ctx.save();
            ctx.rotate((Math.PI / 180) * (swingyNgpoD * 1.2 - 5));
            ctx.beginPath();
            ctx.moveTo((-85 * 0.95) * 0.02, (-53 * 1.4) * 0.02);
            ctx.quadraticCurveTo(-40 * 0.02, 0, 9 * 0.02, 0);
            ctx.stroke();
            ctx.restore();

            // Body
            ctx.strokeStyle = FB(colors.spider, "#000000", 0.15);
            ctx.fillStyle = F(colors.spider);

            ctx.beginPath();
            ctx.arc(0, 0, 42 * 0.02, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
        });
    }

    function drawAphid(ctx, x, y, r, t) {
        withTransform(ctx, x, y, r, () => {
            ctx.lineWidth = 0.29;

            ctx.lineCap = "round";
            ctx.strokeStyle = F(colors.darkGray);

            let swingyNgpoA = 5.92 * Math.sin(Math.sin(t * 7));
            let swingyNgpoB = 5.92 * Math.sin(Math.sin(t * 7 + 2));
            let swingyNgpoC = 5.92 * Math.sin(Math.sin(t * 7 + 4));
            let swingyNgpoD = 5.92 * Math.sin(Math.sin(t * 7 + 6));

            const legX = 58 * 0.02;
            const legY = 38 * 0.02;
            const legCurveX = 28 * 0.02;
            const legEndX = 5 * 0.02;

            function drawLeg(sideX, sideY, swing) {
                ctx.save();
                ctx.rotate((Math.PI / 180) * (swing * 1.2 - 5));

                ctx.beginPath();
                ctx.moveTo(sideX * legX, sideY * legY);
                ctx.quadraticCurveTo(sideX * legCurveX, 0, -sideX * legEndX, 0);
                ctx.stroke();

                ctx.restore();
            }

            drawLeg(.57, 1.3, swingyNgpoA);
            drawLeg(.57, -1.3, swingyNgpoA);
            drawLeg(-.57, 1.3, swingyNgpoD);
            drawLeg(-.57, -1.3, swingyNgpoD);

            ctx.save();
            ctx.rotate(0.1 * Math.sin(Math.sin(t * 7)));
            ctx.beginPath();
            ctx.moveTo(0, 1.1);
            ctx.lineTo(0, -1.1);
            ctx.stroke();
            ctx.restore();

            // Body
            ctx.strokeStyle = FB(colors.honeyGold, "#000000", 0.15);
            ctx.fillStyle = F(colors.honeyGold);

            ctx.beginPath();
            ctx.ellipse(0, 0, 0.884, 0.78, 0, 0, TAU);
            ctx.fill();
            ctx.stroke();
        });
    }

    function drawMosquito(ctx, x, y, r, t) {
        const s = r;
        const wing = Math.sin(t * 12) * 0.077;

        withTransform(ctx, x, y, s, () => {
            ctx.save();
            ctx.translate(1 / 3, 0);

            ctx.lineWidth = 0.3;

            ctx.strokeStyle = F(colors.darkGray);
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(1.625 + wing, 0);
            ctx.stroke();

            const bodycolor = blendHex(colors.fireAnt, colors.spider, 0.625);
            const abdoColor = blendHex(colors.fireAnt, colors.hellMobColor, 0.625);
            ctx.strokeStyle = FB(abdoColor, "#000000", 0.15);
            ctx.fillStyle = F(abdoColor);

            ctx.beginPath();
            ctx.ellipse(-1.15, 0, 1.05, 0.7, 0, 0, TAU);
            ctx.fill();
            ctx.stroke();

            ctx.save();
            ctx.scale(1.35, 1.35);
            ctx.translate(-.553, 0);
            ctx.fillStyle = F("#ffffff");
            ctx.globalAlpha = 0.3;

            ctx.save();
            ctx.rotate(wing - 0.2);
            ctx.translate(0, 0.3);
            ctx.beginPath();
            ctx.ellipse(-0.92 / 2, 0, 0.5125, 0.35, 0, 0, TAU);
            ctx.fill();
            ctx.restore();

            ctx.save();
            ctx.rotate(-wing + 0.2);
            ctx.translate(0, -0.3);
            ctx.beginPath();
            ctx.ellipse(-0.92 / 2, 0, 0.5125, 0.35, 0, 0, TAU);
            ctx.fill();
            ctx.restore();

            ctx.restore();

            ctx.strokeStyle = FB(bodycolor, "#000000", 0.15);
            ctx.fillStyle = F(bodycolor);

            ctx.lineWidth = 0.23;

            ctx.beginPath();
            ctx.arc(0, 0, 1, 0, TAU);
            ctx.fill();
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(0, 0, 0.85, 0, TAU);
            ctx.fill();
            ctx.stroke();
            ctx.restore();
        });
    }

    function drawLovebug(ctx, x, y, r, t) {
        const s = r;
        const wing = Math.sin(t * 12) * 0.077;

        withTransform(ctx, x, y, s, () => {
            ctx.save();
            ctx.translate(1 / 3, 0);

            ctx.lineWidth = 0.3;

            ctx.strokeStyle = F(colors.darkGray);
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(1.625 + wing, 0);
            ctx.stroke();

            const bodycolor = blendHex(colors.fireAnt, colors.spider, 0.625);
            const abdoColor = blendHex(colors.fireAnt, colors.hellMobColor, 0.625);
            ctx.strokeStyle = FB(colors.darkGray, "#000000", 0.15);
            ctx.fillStyle = F(colors.darkGray);

            ctx.beginPath();
            ctx.ellipse(-1.15, 0, 1.05, 0.7, 0, 0, TAU);
            ctx.fill();
            ctx.stroke();

            ctx.save();
            ctx.scale(1.35, 1.35);
            ctx.translate(-.553, 0);
            ctx.fillStyle = F("#ffffff");
            ctx.globalAlpha = 0.3;

            ctx.save();
            ctx.rotate(wing - 0.2);
            ctx.translate(0, 0.3);
            ctx.beginPath();
            ctx.ellipse(-0.92 / 2, 0, 0.5125, 0.35, 0, 0, TAU);
            ctx.fill();
            ctx.restore();

            ctx.save();
            ctx.rotate(-wing + 0.2);
            ctx.translate(0, -0.3);
            ctx.beginPath();
            ctx.ellipse(-0.92 / 2, 0, 0.5125, 0.35, 0, 0, TAU);
            ctx.fill();
            ctx.restore();

            ctx.restore();

            ctx.strokeStyle = FB(colors.orange, "#000000", 0.15);
            ctx.fillStyle = F(colors.orange);

            ctx.lineWidth = 0.23;

            ctx.beginPath();
            ctx.arc(0, 0, 1, 0, TAU);
            ctx.fill();
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(0, 0, 0.85, 0, TAU);
            ctx.fill();
            ctx.stroke();
            ctx.restore();

            ctx.save();
            ctx.scale(0.7, 0.7);
            ctx.translate(0.5, 0);

            ctx.lineWidth = 0.23;
            ctx.fillStyle = F(colors.darkGray);
            ctx.strokeStyle = F(colors.darkGray);
            ctx.beginPath();
            ctx.moveTo(0.4, 0.55);
            ctx.lineTo(3, 1.3);
            ctx.quadraticCurveTo(1.1, 0.3, 0.4, 0.55);
            ctx.fill();
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(0.4, -0.55);
            ctx.lineTo(3, -1.3);
            ctx.quadraticCurveTo(1.1, -0.3, 0.4, -0.55);
            ctx.fill();
            ctx.stroke();

            ctx.restore();
        });
    }

    function drawHole(ctx, x, y, r, color) {
        withTransform(ctx, x, y, r, () => {
            ctx.fillStyle = F(color);
            ctx.beginPath();
            ctx.arc(0, 0, 1, 0, TAU);
            ctx.fill();

            ctx.fillStyle = FB(color, "#000000", 0.15);
            ctx.beginPath();
            ctx.arc(0, 0, .66, 0, TAU);
            ctx.fill();

            ctx.fillStyle = FB(color, "#000000", 0.3);
            ctx.beginPath();
            ctx.arc(0, 0, .33, 0, TAU);
            ctx.fill();
        });
    }

    function drawStinkbug(ctx, x, y, r, t) {
        const a = Math.sin(t * 7) * 0.05;
        const wiggle = Math.sin(t * 5) * 0.025;
        withTransform(ctx, x, y, r, () => {
            ctx.lineWidth = 0.15;
            ctx.strokeStyle = F(colors.darkGray);
            ctx.beginPath();
            ctx.moveTo(-0.97 + a, 0.57 + a);
            ctx.quadraticCurveTo(0, 0, -0.97 + a, -0.57 - a);
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(-0.17 + a, 1.27 + a);
            ctx.quadraticCurveTo(0, 0, -0.17 + a, -1.27 - a);
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(0.57 + a, 0.97);
            ctx.quadraticCurveTo(0, 0, 0.57 + a, -0.97);
            ctx.stroke();

            ctx.strokeStyle = FB(colors.peaGreen, "#000000", 0.15);
            ctx.fillStyle = F(colors.peaGreen);
            ctx.beginPath();
            ctx.ellipse(-0.05, 0, 0.78, 0.99, 0, 0, TAU);
            ctx.fill();
            ctx.stroke();

            ctx.save();
            ctx.translate(0.3, 0);
            const path = new Path2D("m 0.417 0.3902 c -0.1667 0.3641 -0.0674 0.6332 -0.2341 0.2691 c -0.1667 -0.3641 -0.1667 -0.9545 0 -1.3186 c 0.1667 -0.3641 0.0674 -0.095 0.2341 0.2691 c 0.1667 0.3641 0.1667 0.4162 0 0.7804 z");
            ctx.strokeStyle = FB(colors.leafGreen, "#000000", 0.15);
            ctx.fillStyle = F(colors.leafGreen);
            ctx.fill(path);
            ctx.stroke(path);
            ctx.restore();

            ctx.fillStyle = ctx.strokeStyle = F(colors.stingerBlack);
            ctx.beginPath();

            // upper curve
            ctx.moveTo(0.85, 0.16);
            ctx.quadraticCurveTo(1.36, 0.18, 1.68, 0.49 + wiggle);
            ctx.quadraticCurveTo(1.26, 0.30, 0.85, 0.16);

            // lower curve (mirrored)
            ctx.moveTo(0.85, -0.16);
            ctx.quadraticCurveTo(1.36, -0.18, 1.68, -0.49 - wiggle);
            ctx.quadraticCurveTo(1.26, -0.30, 0.85, -0.16);

            ctx.closePath();
            ctx.fill();
            ctx.stroke();
        });
    }

    function drawBubble(ctx, x, y, r) {
        withTransform(ctx, x, y, r, () => {
            ctx.lineWidth = 0.05;
            ctx.strokeStyle = F(colors.bubbleGrey);
            ctx.globalAlpha = 0.85;
            ctx.beginPath();
            ctx.arc(0, 0, 1, 0, TAU);
            ctx.stroke();
            ctx.fillStyle = F(colors.bubbleGrey);
            ctx.globalAlpha = 0.25;
            ctx.fill();

            ctx.fillStyle = F(colors.white);
            ctx.beginPath();
            ctx.arc(.35, .35, .25, 0, TAU);
            ctx.fill();
            ctx.globalAlpha = 1;
        });
    }

    function drawJellyfish(ctx, x, y, r, t, faction) {
        const color =
            faction === 1 || faction === "PLAYER" || faction === "player"
                ? colors.playerYellow
                : colors.jellyfish;
        withTransform(ctx, x, y, r, () => {
            ctx.lineWidth = 0.05;
            ctx.strokeStyle = F(color);
            ctx.globalAlpha = 0.95;
            ctx.beginPath();
            ctx.arc(0, 0, 1, 0, TAU);
            ctx.stroke();
            ctx.fillStyle = F(color);
            ctx.globalAlpha = 0.45;
            ctx.fill();

            //tentacles
            ctx.lineWidth = 0.15;
            ctx.globalAlpha = 0.95;
            ctx.strokeStyle = F(color);
            for (let i = 0; i < 8; i++) {
                const angle = (TAU / 8) * i;
                const wiggle = Math.sin(t + i) * 0.35;
                ctx.save();
                ctx.rotate(angle);

                ctx.beginPath();
                ctx.moveTo(0.7, 0);
                ctx.quadraticCurveTo(1, 0, 1.5, wiggle);
                ctx.stroke();

                ctx.restore();
            }
            ctx.globalAlpha = 1;
        });
    }

    function drawCrab(ctx, x, y, r, t) {
        const legSwingSpeed = 3;
        const legSwingAmount = 0.4;

        const clawSwing = -0.2 * Math.cos(t * legSwingSpeed) + 0.5;
        withTransform(ctx, x, y, r, () => {
            //Legs (stolen code from flowr.fun)
            ctx.lineWidth = .2;
            ctx.strokeStyle = ctx.fillStyle = F(colors.crabLimbBrown);

            ctx.save();

            ctx.rotate(Math.PI / 2);

            for (let i = 4; i--; i > 0) {
                let rotateAmount = i * 0.34906 - 0.34906 - 0.17453292 + Math.cos(t * 2 + i) * 0.1;
                ctx.save();
                ctx.rotate(rotateAmount);
                ctx.beginPath();
                ctx.moveTo(0, 0);
                ctx.lineTo(1.25, 0);
                ctx.lineTo(1.35, (rotateAmount) / 3);
                ctx.stroke();
                ctx.closePath();
                ctx.beginPath();
                ctx.moveTo(0, 0);
                ctx.lineTo(-1.25, 0);
                ctx.lineTo(-1.35, -(rotateAmount) / 3);
                ctx.stroke();
                ctx.closePath();
                ctx.restore();
            }

            ctx.restore();

            ctx.save();
            ctx.scale(0.016, 0.016);
            ctx.translate(12, 39); // center on old (0,46)
            ctx.rotate(clawSwing)
            ctx.beginPath(); // Start a new path
            ctx.moveTo(0, 0);
            ctx.quadraticCurveTo(50, -10, 55, -30);
            ctx.lineTo(0, 0);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.beginPath(); // Start a new path
            ctx.moveTo(0, 0);
            ctx.quadraticCurveTo(50, -10, 42, -36);
            ctx.stroke(); // Draws the line
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.restore();

            ctx.save();
            ctx.scale(1.015, 1.015);
            ctx.lineWidth = .15;
            ctx.fillStyle = F(colors.crabBodyOrange);
            ctx.strokeStyle = FB(colors.crabBodyOrange, "#000000", 0.2);
            ctx.beginPath();
            ctx.ellipse(0, 0, 0.675, 0.9, 0, 0, TAU);
            ctx.fill();
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(.375, .3);
            ctx.quadraticCurveTo(0, .1625, -.375, .3);
            ctx.moveTo(.375, -.3);
            ctx.quadraticCurveTo(0, -.1625, -.375, -.3);
            ctx.stroke();

            ctx.restore();
        });
    }

    function drawLeech(ctx, mob, x, y, r, t) {
        const bodyColor = colors.stingerBlack;
        const outlineColor = blendHex(colors.stingerBlack, "#000000", 0.15);
        const mouthColor = colors.stingerBlack;

        const segs = Array.isArray(mob.bodySegments) ? mob.bodySegments : [];
        const anim = Math.sin(t * 8) * 0.05;

        withTransform(ctx, 0, 0, r, () => {
            const wiggle = Math.sin(t * 7) * 0.05;

            ctx.lineWidth = 0.375;

            ctx.strokeStyle = F(colors.darkGray);
            ctx.beginPath();
            ctx.moveTo(-.1, 0.75);
            ctx.lineTo(1.45, 0.45 + anim);
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(-.1, -0.75);
            ctx.lineTo(1.45, -0.45 - anim);
            ctx.stroke();
        });

        ctx.save();
        ctx.rotate(-(mob.angle || 0));
        ctx.translate(-x, -y);

        const points = [];

        for (let i = segs.length - 1; i >= 0; i--) {
            const seg = segs[i];
            if (!seg) continue;

            points.push({
                x: x + ((seg.x ?? mob.x) - (mob.x ?? 0)),
                y: y + ((seg.y ?? mob.y) - (mob.y ?? 0)),
                r: seg.radius || r * 0.75
            });
        }

        points.push({ x, y, r });

        if (points.length >= 2) {
            const avgR =
                points.reduce((sum, p) => sum + (p.r || r), 0) / points.length;

            ctx.lineCap = "round";
            ctx.lineJoin = "round";

            // darker outline underneath
            ctx.strokeStyle = F(outlineColor);
            ctx.lineWidth = 2 * r;

            ctx.beginPath();
            ctx.moveTo(points[0].x, points[0].y);

            for (let i = 1; i < points.length - 1; i++) {
                const mx = (points[i].x + points[i + 1].x) * 0.5;
                const my = (points[i].y + points[i + 1].y) * 0.5;
                ctx.quadraticCurveTo(points[i].x, points[i].y, mx, my);
            }

            const last = points[points.length - 1];
            ctx.lineTo(last.x, last.y);
            ctx.stroke();

            // main body line
            ctx.strokeStyle = F(bodyColor);
            ctx.lineWidth = .78 * r * 2;

            ctx.beginPath();
            ctx.moveTo(points[0].x, points[0].y);

            for (let i = 1; i < points.length - 1; i++) {
                const mx = (points[i].x + points[i + 1].x) * 0.5;
                const my = (points[i].y + points[i + 1].y) * 0.5;
                ctx.quadraticCurveTo(points[i].x, points[i].y, mx, my);
            }

            ctx.lineTo(last.x, last.y);
            ctx.stroke();
        }

        ctx.restore();
    }

    function drawWorm(ctx, mob, x, y, r, t) {
        const bodyColor = colors.starfish;
        const outlineColor = blendHex(colors.starfish, "#000000", 0.15);

        const segs = Array.isArray(mob.bodySegments) ? mob.bodySegments : [];
        const anim = Math.sin(t * 8) * 0.05;

        ctx.save();
        ctx.rotate(-(mob.angle || 0));
        ctx.translate(-x, -y);

        const points = [];

        for (let i = segs.length - 1; i >= 0; i--) {
            const seg = segs[i];
            if (!seg) continue;

            points.push({
                x: x + ((seg.x ?? mob.x) - (mob.x ?? 0)),
                y: y + ((seg.y ?? mob.y) - (mob.y ?? 0)),
                r: seg.radius || r * 0.75
            });
        }

        points.push({ x, y, r });

        if (points.length >= 2) {
            const avgR =
                points.reduce((sum, p) => sum + (p.r || r), 0) / points.length;

            ctx.lineCap = "round";
            ctx.lineJoin = "round";

            // darker outline underneath
            ctx.strokeStyle = F(outlineColor);
            ctx.lineWidth = 2 * r;

            ctx.beginPath();
            ctx.moveTo(points[0].x, points[0].y);

            for (let i = 1; i < points.length - 1; i++) {
                const mx = (points[i].x + points[i + 1].x) * 0.5;
                const my = (points[i].y + points[i + 1].y) * 0.5;
                ctx.quadraticCurveTo(points[i].x, points[i].y, mx, my);
            }

            const last = points[points.length - 1];
            ctx.lineTo(last.x, last.y);
            ctx.stroke();

            // main body line
            ctx.strokeStyle = F(bodyColor);
            ctx.lineWidth = .69 * r * 2;

            ctx.beginPath();
            ctx.moveTo(points[0].x, points[0].y);

            for (let i = 1; i < points.length - 1; i++) {
                const mx = (points[i].x + points[i + 1].x) * 0.5;
                const my = (points[i].y + points[i + 1].y) * 0.5;
                ctx.quadraticCurveTo(points[i].x, points[i].y, mx, my);
            }

            ctx.lineTo(last.x, last.y);
            ctx.stroke();

            // vertical body stripes
            ctx.strokeStyle = F(outlineColor);
            ctx.lineWidth = r * 0.12;
            ctx.lineCap = "round";

            for (let i = 1; i < points.length - 1; i++) {
                const p = points[i];
                const next = points[i + 1];

                const dx = next.x - p.x;
                const dy = next.y - p.y;
                const len = Math.hypot(dx, dy);
                if (len < 0.001) continue;

                // perpendicular to body direction
                const px = -dy / len;
                const py = dx / len;

                const stripeLen = p.r * 2;

                ctx.beginPath();
                ctx.moveTo(
                    p.x - px * stripeLen * 0.5,
                    p.y - py * stripeLen * 0.5
                );
                ctx.lineTo(
                    p.x + px * stripeLen * 0.5,
                    p.y + py * stripeLen * 0.5
                );
                ctx.stroke();
            }
        }

        ctx.restore();
    }

    function drawStarfish(ctx, x, y, r, t, hpPercent) {
        withTransform(ctx, x, y, r, () => {
            ctx.save();

            const base = colors.starfish;

            const fill = F(base);
            const outline = FB(base, "#000000", 0.15);
            const spot = FB(base, "#ffffff", 0.28);

            const totalArms = 5;
            const stepRad = TAU / totalArms;

            const longRadius = 1.0;
            const shortRadius = 0.3;

            const longCurveHeight = 0.7;
            const shortCurveHeight = 0.05;

            hpPercent = Math.max(0, Math.min(1, hpPercent));

            const blendRange = 0.05;

            /*
                Arm indexes:
                0 = arm 1
                1 = arm 2
                2 = arm 3
                3 = arm 4
                4 = arm 5
    
                Fully long at:
                100%: 1, 2, 3, 4, 5
                 80%: 1, 2, 3, 4
                 60%: 1, 3, 4
                 40%: 1, 4
                 20%: 4
    
                Arms shrink in this order:
                arm 5 at 80%
                arm 2 at 60%
                arm 3 at 40%
                arm 1 at 20%
            */

            function clamp01(v) {
                return Math.max(0, Math.min(1, v));
            }

            function smoothstep(v) {
                v = clamp01(v);
                return v * v * (3 - 2 * v);
            }

            function armKeepAmount(threshold) {
                /*
                    Full length at/above threshold.
                    Smoothly shrinks over blendRange below threshold.
                */
                if (hpPercent >= threshold) return 1.0;

                const raw = (threshold - hpPercent) / blendRange; // 0..1 across the shrink window
                return 1.0 - smoothstep(raw);
            }

            const armAmounts = [
                armKeepAmount(0.2), // arm 1
                armKeepAmount(0.6), // arm 2
                armKeepAmount(0.4), // arm 3
                1.0,                // arm 4 always survives
                armKeepAmount(0.8)  // arm 5
            ];

            ctx.rotate(t * 3);

            function getArmRadius(i) {
                return shortRadius + (longRadius - shortRadius) * armAmounts[i];
            }

            function getCurveHeight(i) {
                return shortCurveHeight + (longCurveHeight - shortCurveHeight) * armAmounts[i];
            }

            function buildStarfishPath() {
                ctx.beginPath();

                const firstRadius = getArmRadius(0);
                ctx.moveTo(firstRadius, 0);

                for (let i = 0; i < totalArms; i++) {
                    const next = (i + 1) % totalArms;

                    const a = i * stepRad;
                    const a2 = (i + 1) * stepRad;

                    const r1 = getArmRadius(i);
                    const r2 = getArmRadius(next);

                    const x1 = Math.cos(a) * r1;
                    const y1 = Math.sin(a) * r1;
                    const x2 = Math.cos(a2) * r2;
                    const y2 = Math.sin(a2) * r2;

                    const mid = a + stepRad * 0.5;
                    const mx = (x1 + x2) / 2;
                    const my = (y1 + y2) / 2;

                    const curve = Math.min(getCurveHeight(i), getCurveHeight(next));

                    const cx = mx - Math.cos(mid) * curve;
                    const cy = my - Math.sin(mid) * curve;

                    ctx.quadraticCurveTo(cx, cy, x2, y2);
                }

                ctx.closePath();
            }

            // outer outline
            ctx.lineWidth = 0.4;
            ctx.strokeStyle = outline;
            buildStarfishPath();
            ctx.stroke();

            // inner filled body
            ctx.lineWidth = 0.2;
            ctx.fillStyle = fill;
            ctx.strokeStyle = fill;
            buildStarfishPath();
            ctx.fill();
            ctx.stroke();

            // spots fade out as arms shrink
            ctx.fillStyle = spot;

            for (let i = 0; i < totalArms; i++) {
                const amount = armAmounts[i];

                // Skip basically-short arms so tiny dots don't hover around like sad confetti.
                if (amount <= 0.08) continue;

                const a = i * stepRad;
                const armRadius = getArmRadius(i);

                const x1 = Math.cos(a) * armRadius * 0.88;
                const y1 = Math.sin(a) * armRadius * 0.88;

                ctx.save();
                ctx.globalAlpha *= amount;

                ctx.beginPath();
                ctx.arc(x1, y1, 0.08 * amount, 0, TAU);
                ctx.fill();

                ctx.beginPath();
                ctx.arc(x1 * 0.68, y1 * 0.68, 0.11 * amount, 0, TAU);
                ctx.fill();

                ctx.beginPath();
                ctx.arc(x1 * 0.68 * 0.45, y1 * 0.68 * 0.48, 0.13 * amount, 0, TAU);
                ctx.fill();

                ctx.restore();
            }

            ctx.restore();
        });
    }

    function drawSilverfish(ctx, x, y, r, t) {
        const a = Math.sin(t * 12) * 0.25;
        const b = Math.sin(t * -12) * 0.215;
        const wiggle = Math.sin(t * 5) * 0.025;
        withTransform(ctx, x, y, r, () => {
            const bodyPath = new Path2D("m 1.0303 0 c 0 0.4152 -0.2778 0.7518 -0.7291 0.7518 c -0.4513 0 -1.4339 -0.175 -1.4339 -0.7518 c 0 -0.5769 0.9826 -0.7518 1.4339 -0.7518 c 0.4513 0 0.7291 0.3366 0.7291 0.7518 z");

            ctx.lineWidth = 0.155;
            ctx.strokeStyle = F(colors.darkGray);

            // tail

            ctx.beginPath();
            ctx.moveTo(0, .1);
            ctx.lineTo(0, -.1);
            ctx.lineTo(-1.67, 0);
            ctx.closePath();
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.quadraticCurveTo(-.987, 0, -1.42, 0.6);
            ctx.quadraticCurveTo(-.887, 0, 0, 0.25);
            ctx.closePath();
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.quadraticCurveTo(-.987, 0, -1.42, -0.6);
            ctx.quadraticCurveTo(-.887, 0, 0, -0.25);
            ctx.closePath();
            ctx.stroke();

            // legs

            ctx.save();
            ctx.rotate(a);
            ctx.beginPath();
            ctx.moveTo(0, 1.25);
            ctx.lineTo(0, 0);
            ctx.stroke();
            ctx.restore();

            ctx.save();
            ctx.rotate(a);
            ctx.beginPath();
            ctx.moveTo(0, -1.25);
            ctx.lineTo(0, 0);
            ctx.stroke();
            ctx.restore();

            ctx.save();
            ctx.rotate(b);
            ctx.beginPath();
            ctx.moveTo(-.8, .79);
            ctx.quadraticCurveTo(0, -.1, .8, .79);
            ctx.stroke();
            ctx.restore();

            ctx.save();
            ctx.rotate(b);
            ctx.beginPath();
            ctx.moveTo(-.8, -.79);
            ctx.quadraticCurveTo(0, .1, .8, -.79);
            ctx.stroke();
            ctx.restore();

            // main body

            ctx.fillStyle = F(colors.silverfish);
            ctx.strokeStyle = FB(colors.silverfish, "#000000", 0.2);
            ctx.fill(bodyPath);
            ctx.stroke(bodyPath);

            // accents

            ctx.beginPath();
            ctx.moveTo(0.4, 0.46);
            ctx.quadraticCurveTo(0.25, 0, 0.4, -0.46);
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(-0.05, 0.46);
            ctx.quadraticCurveTo(-0.12, 0, -0.05, -0.46);
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(-0.6, 0.26);
            ctx.quadraticCurveTo(-0.45, 0, -0.6, -0.26);
            ctx.stroke();

            // antennae
            ctx.save();
            ctx.scale(1.2, 1.2);
            ctx.translate(-.17, 0);
            ctx.lineWidth = 0.10;
            ctx.fillStyle = F(colors.darkGray);
            ctx.strokeStyle = F(colors.darkGray);

            ctx.beginPath();

            // upper curve
            ctx.moveTo(0.85, 0.16);
            ctx.quadraticCurveTo(1.36, 0.18, 1.68, 0.49 + wiggle);
            ctx.quadraticCurveTo(1.26, 0.30, 0.85, 0.16);

            // lower curve (mirrored)
            ctx.moveTo(0.85, -0.16);
            ctx.quadraticCurveTo(1.36, -0.18, 1.68, -0.49 - wiggle);
            ctx.quadraticCurveTo(1.26, -0.30, 0.85, -0.16);

            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.restore();
        });
    }

    function drawSponge(ctx, x, y, r, rands) {
        withTransform(ctx, x, y, r, () => {
            ctx.lineWidth = 0.075;

            const color = [
                colors.grapePurple,
                colors.cumWhite,
                colors.rosePink,
                colors.irisPurple,
                colors.diepTriangle
            ];

            const spongeColor = color[Math.floor(rands[0] * color.length)];

            ctx.strokeStyle = FB(spongeColor, "#000000", 0.15);
            ctx.fillStyle = F(spongeColor);

            ctx.lineWidth = 0.15;
            drawBumpyPolygon(ctx, 0, 0, 16, 1);
            ctx.fill();
            ctx.stroke();

            // pores
            ctx.fillStyle = FB(spongeColor, "#000000", 0.25);
            ctx.strokeStyle = FB(spongeColor, "#000000", 0.4);
            ctx.lineWidth = 0.03;

            for (let i = 1; i < 10; i++) {
                const angle = rands[i] * Math.PI * 2;
                const dist = Math.sqrt(rands[(i + 1) % 10]) * 0.65;
                const size = 0.04 + rands[(i + 2) % 10] * 0.05;

                const px = Math.cos(angle) * dist * 1.5;
                const py = Math.sin(angle) * dist * 1.5;

                ctx.beginPath();
                ctx.arc(px, py, size, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();
            }
        });
    }

    function drawDemon(ctx, x, y, r, t) {
        const angle = 45 * (Math.PI / 180);
        const angleB = 160 * (Math.PI / 180);
        withTransform(ctx, x, y, r, () => {
            ctx.lineWidth = 0.175;

            ctx.fillStyle = F(colors.darkGray);

            const teethCount = 6;     // how many spikes
            const ringR = 0.73;        // radius of the teeth circle
            const toothLen = 0.5;     // spike length toward center
            const toothW = 0.135;      // spike base width

            const arc = TAU / 4.9799;          // how wide the "tooth fan" is (same as your old spread)
            const centerAng = Math.PI;     // LEFT side of the teeth circle
            const step = (teethCount <= 1) ? 0 : arc / (teethCount - 1);

            for (let i = 0; i < teethCount; i++) {
                const gog = Math.sin(t * 3 + i) * 0.075;

                const ang = centerAng - arc * 0.5 + i * step;

                const ox = Math.cos(ang) * ringR + 1.32;
                const oy = Math.sin(ang) * ringR;

                // direction toward center (fixed)
                let dx = -Math.cos(ang);
                let dy = -Math.sin(ang);

                // normalize so the push is actually “forward”
                const inv = 1 / Math.hypot(dx, dy);
                dx *= inv;
                dy *= inv;

                const slide = gog * 0.3;   // scale to taste
                const sox = ox + dx * slide;
                const soy = oy + dy * slide;

                const px = -dy;
                const py = dx;

                const bx1 = ox + px * (toothW * 0.5);
                const by1 = oy + py * (toothW * 0.5);
                const bx2 = ox - px * (toothW * 0.5);
                const by2 = oy - py * (toothW * 0.5);

                // move tip back/forward along facing direction
                const len = toothLen + gog;          // or toothLen * (1 + gog)
                const tx = sox + dx * len;
                const ty = soy + dy * len;

                ctx.beginPath();
                ctx.moveTo(bx1, by1);
                ctx.lineTo(bx2, by2);
                ctx.lineTo(tx, ty);
                ctx.closePath();
                ctx.fill();
            }

            ctx.fillStyle = F(colors.hellMobColor);
            ctx.strokeStyle = FB(colors.hellMobColor, "#000000", 0.125);
            ctx.lineWidth = .1;
            ctx.beginPath();
            ctx.ellipse(0, 0, 1, 0.667, 0, angle, -angle);
            ctx.arc(1.765, 0, 1.15, -angleB, angleB, true);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            // eye
            ctx.fillStyle = F(colors.cumWhite);
            ctx.strokeStyle = FB(colors.cumWhite, "#000000", 0.125);
            ctx.beginPath();
            ctx.arc(0, 0, 0.5, 0, TAU);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = F(colors.stingerBlack);
            ctx.beginPath();
            ctx.arc(.25, 0, .125, 0, TAU);
            ctx.fill();
        });
    }

    function drawDigger(ctx, x, y, r, t, aXXX) {
        withTransform(ctx, x, y, r, () => {

            ctx.save();
            ctx.rotate(t);

            ctx.beginPath();

            ctx.fillStyle = F("#111111");

            const sides = 8;
            const radius = 1.34;

            for (let i = 0; i <= sides; i++) {
                const angle = (i / sides) * 2 * Math.PI;
                const x = Math.cos(angle) * radius;
                const y = Math.sin(angle) * radius;

                if (i === 0) {
                    ctx.moveTo(x, y);
                } else {
                    const prevAngle = ((i - 1) / sides) * 2 * Math.PI;
                    const midX = Math.cos(prevAngle + (angle - prevAngle) / 2) * radius * 0.78;
                    const midY = Math.sin(prevAngle + (angle - prevAngle) / 2) * radius * 0.78;
                    ctx.quadraticCurveTo(midX, midY, x, y);
                }
            }

            ctx.fill();
            ctx.restore();

            ctx.save();
            ctx.rotate(-aXXX);

            ctx.fillStyle = F(colors.mecha);
            ctx.strokeStyle = FB(colors.mecha, "#000000", 0.15);
            ctx.lineWidth = .1;
            ctx.beginPath();
            ctx.arc(0, 0, 1, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = F(colors.darkGray);
            ctx.lineWidth = .04;

            const rectX = -.3, rectY = -.2;
            const rectW = .35, rectH = .32 * 1.62;

            // eyes
            ctx.beginPath();
            ctx.rect(rectX - rectW / 2, rectY - rectH / 2, rectW, rectH);
            ctx.fill();

            ctx.beginPath();
            ctx.rect(-rectX - rectW / 2, rectY - rectH / 2, rectW, rectH);
            ctx.fill();

            // pupils
            const pupilScale = 0.5;
            const pupilW = rectW * pupilScale;
            const pupilH = rectH * pupilScale;

            const angle = aXXX;
            const vx = Math.cos(angle);
            const vy = Math.sin(angle);

            const maxOffsetX = ((rectW - pupilW) / 2) * 0.9;
            const maxOffsetY = ((rectH - pupilH) / 2) * 0.9;

            const offsetX = vx * maxOffsetX;
            const offsetY = vy * maxOffsetY;

            ctx.fillStyle = F("#ffffff");

            ctx.beginPath();
            ctx.rect(rectX + offsetX - pupilW / 2, rectY + offsetY - pupilH / 2, pupilW, pupilH);
            ctx.fill();

            ctx.beginPath();
            ctx.rect(-rectX + offsetX - pupilW / 2, rectY + offsetY - pupilH / 2, pupilW, pupilH);
            ctx.fill();

            //if (mob.state === "chase") {
            ctx.fillStyle = F(colors.mecha);
            ctx.beginPath();
            ctx.moveTo(-.5, -.5);
            ctx.lineTo(0, -.2);
            ctx.lineTo(.5, -.5);
            ctx.closePath();
            ctx.fill();
            //}

            ctx.lineWidth = .07;
            ctx.lineCap = "square";
            ctx.strokeStyle = F(colors.darkGray);

            const offset = -.2;
            const mouthWidth = .25;

            ctx.beginPath();
            ctx.moveTo(mouthWidth, .42);
            ctx.quadraticCurveTo(0, .42 + offset, -mouthWidth, .42);
            ctx.stroke();

            ctx.restore();
        });
    }

    function drawTank(ctx, x, y, r) {
        withTransform(ctx, x, y, r, () => {
            ctx.lineWidth = .15;
            ctx.fillStyle = F(colors.mecha);
            ctx.strokeStyle = FB(colors.mecha, "#000000", 0.15);
            ctx.fillRect(0, -.375, 2, 0.75);
            ctx.strokeRect(0, -.375, 2, 0.75);

            ctx.fillStyle = F(colors.diepBlue);
            ctx.strokeStyle = FB(colors.diepBlue, "#000000", 0.15);
            ctx.beginPath();
            ctx.arc(0, 0, 1, 0, TAU);
            ctx.fill();
            ctx.stroke();
        });
    }

    function drawMayfly(ctx, x, y, r, t) {
        const wingFlap = Math.sin(t * 12) * 0.25;
        const wiggle = Math.sin(t * 5) * 0.025;
        withTransform(ctx, x, y, r, () => {
            ctx.globalAlpha = 1;
            ctx.lineWidth = 0.16;
            ctx.fillStyle = F(colors.mayfly);
            ctx.strokeStyle = FB(colors.mayfly, "#000000", 0.15);
            ctx.beginPath();
            ctx.ellipse(-.76, 0, 2.18, 0.56, 0, 0, TAU);
            ctx.fill();
            ctx.stroke();

            ctx.save();
            ctx.beginPath();
            ctx.ellipse(-.76, 0, 2.18, 0.56, 0, 0, TAU);
            ctx.clip();

            const cpa = -1.44, cpb = .315;
            ctx.beginPath();
            ctx.moveTo(cpa, cpb);
            ctx.quadraticCurveTo(.4, cpb, .4, 0);
            ctx.quadraticCurveTo(.4, -cpb, cpa, -cpb);
            ctx.stroke();

            ctx.fillStyle = F(colors.mayfly);
            ctx.strokeStyle = FB(colors.mayfly, "#000000", 0.15);
            ctx.beginPath();
            ctx.ellipse(-.76, 0, 1.58, 1.06, 0, 0, TAU);
            ctx.stroke();

            ctx.restore();
            ctx.globalAlpha = 0.5;
            ctx.fillStyle = FB(colors.mayfly, colors.roachHead, 0.75);
            const wingPath = new Path2D("M -0.1801 1.0173 c -0.1001 0.1051 -0.4463 -0.1673 -0.4474 -0.3659 c -0.0014 -0.2478 0.4464 -0.6894 0.595 -0.6126 c 0.0441 0.0228 0.0065 0.8167 -0.1476 0.9785 z");
            ctx.save();
            ctx.scale(4, 4);
            ctx.translate(0.16, 0);
            ctx.rotate(wingFlap);
            ctx.fill(wingPath);
            ctx.restore();

            ctx.save();
            ctx.scale(4, -4);
            ctx.translate(0.16, 0);
            ctx.rotate(wingFlap);
            ctx.fill(wingPath);
            ctx.restore();

            ctx.globalAlpha = 1;
            ctx.fillStyle = F(colors.mayflyHead);
            ctx.strokeStyle = FB(colors.mayflyHead, "#000000", 0.15);
            ctx.beginPath();
            ctx.ellipse(1.4, 0, .48, .56, 0, 0, TAU);
            ctx.fill();
            ctx.stroke();


            ctx.fillStyle = F(colors.mayfly);
            ctx.strokeStyle = FB(colors.mayfly, "#000000", 0.15);
            ctx.beginPath();
            ctx.ellipse(.4, 0, .9, .76, 0, 0, TAU);
            ctx.fill();
            ctx.stroke();

            ctx.save();
            ctx.scale(1.5, 1.5);
            ctx.translate(0.14, 0);
            ctx.lineWidth = 0.06;
            ctx.fillStyle = F(colors.stingerBlack);
            ctx.strokeStyle = F(colors.stingerBlack);
            ctx.beginPath();

            // upper curve
            ctx.moveTo(0.85, 0.16);
            ctx.quadraticCurveTo(1.36, 0.18, 1.68, 0.49 + wiggle);
            ctx.quadraticCurveTo(1.26, 0.30, 0.85, 0.16);

            // lower curve (mirrored)
            ctx.moveTo(0.85, -0.16);
            ctx.quadraticCurveTo(1.36, -0.18, 1.68, -0.49 - wiggle);
            ctx.quadraticCurveTo(1.26, -0.30, 0.85, -0.16);

            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.restore();
        });
    }

    function drawLilypad(ctx, x, y, r) {
        withTransform(ctx, x, y, r, () => {
            ctx.lineWidth = 0.15;
            ctx.fillStyle = F(colors.leafGreen);
            ctx.strokeStyle = FB(colors.leafGreen, "#000000", 0.15);
            ctx.beginPath();
            ctx.arc(0, 0, 1, 0, TAU * .88);
            ctx.lineTo(0, 0);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
        });
    }

    function drawRat(ctx, x, y, r, t) {
        const tailSwing = Math.sin(t * 4) * 0.08;
        const whisker = Math.sin(t * 5) * 0.02;

        withTransform(ctx, x, y, r, () => {
            // Tail
            ctx.strokeStyle = F("#c98b9d");
            ctx.lineWidth = 0.12;
            ctx.beginPath();
            ctx.moveTo(-0.95, 0);
            ctx.bezierCurveTo(
                -1.7, -0.15,
                -2.1, 0.5 + tailSwing,
                -2.6, 0.15 + tailSwing
            );
            ctx.stroke();

            // Hind feet
            ctx.fillStyle = F("#dca3b3");
            ctx.beginPath();
            ctx.ellipse(-0.55, 0.55, 0.16, 0.08, 0, 0, TAU);
            ctx.fill();
            ctx.beginPath();
            ctx.ellipse(-0.55, -0.55, 0.16, 0.08, 0, 0, TAU);
            ctx.fill();

            // Body
            ctx.fillStyle = F("#777777");
            ctx.strokeStyle = FB("#777777", "#000000", 0.18);
            ctx.lineWidth = 0.12;

            ctx.beginPath();
            ctx.ellipse(-0.2, 0, 1.0, 0.72, 0, 0, TAU);
            ctx.fill();
            ctx.stroke();

            // Head
            ctx.beginPath();
            ctx.arc(0.85, 0, 0.52, 0, TAU);
            ctx.fill();
            ctx.stroke();

            // Ears
            ctx.fillStyle = F("#dca3b3");
            ctx.strokeStyle = FB("#dca3b3", "#000000", 0.18);

            ctx.beginPath();
            ctx.arc(0.68, -0.43, 0.18, 0, TAU);
            ctx.fill();
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(0.68, 0.43, 0.18, 0, TAU);
            ctx.fill();
            ctx.stroke();

            // Nose
            ctx.fillStyle = F("#f0a6b6");
            ctx.beginPath();
            ctx.arc(1.34, 0, 0.08, 0, TAU);
            ctx.fill();

            // Eyes
            ctx.fillStyle = F(colors.darkGray);
            ctx.beginPath();
            ctx.arc(1.0, -0.16, 0.06, 0, TAU);
            ctx.fill();

            ctx.beginPath();
            ctx.arc(1.0, 0.16, 0.06, 0, TAU);
            ctx.fill();

            // Whiskers
            ctx.strokeStyle = F(colors.darkGray);
            ctx.lineWidth = 0.04;

            for (let i = -1; i <= 1; i++) {
                ctx.beginPath();
                ctx.moveTo(1.18, 0.02);
                ctx.lineTo(1.52, i * 0.12 + whisker);
                ctx.stroke();

                ctx.beginPath();
                ctx.moveTo(1.18, -0.02);
                ctx.lineTo(1.52, -(i * 0.12 + whisker));
                ctx.stroke();
            }

            // Front feet
            ctx.fillStyle = F("#dca3b3");

            ctx.beginPath();
            ctx.ellipse(0.62, 0.43, 0.12, 0.07, 0, 0, TAU);
            ctx.fill();

            ctx.beginPath();
            ctx.ellipse(0.62, -0.43, 0.12, 0.07, 0, 0, TAU);
            ctx.fill();
        });
    }

    function drawDragonfly(ctx, x, y, r, t, flashColor = "#ffffff", redPerc = 0) {
        const s = r;
        const time = t ?? nowSec();
        const wobble = Math.sin(time * 5) * 0.08;
        const wingBeat = Math.sin(time * 18) * 0.12;

        withTransform(ctx, x, y, s, () => {
            const tailDark = F("#093259");
            const tailMid = F("#0e4f8c");
            const accent = F("#093259");
            const mandibleFill = F("#222222");
            const headStroke = F("#10589c");
            const headFill = F("#1267b6");

            ctx.lineCap = "round";
            ctx.lineJoin = "round";

            // tail
            ctx.strokeStyle = tailDark;
            ctx.lineWidth = 0.7;
            ctx.beginPath();
            ctx.moveTo(-1.5, 0);
            ctx.lineTo(0.6, 0);
            ctx.stroke();

            ctx.strokeStyle = tailMid;
            ctx.lineWidth = 0.5;
            ctx.beginPath();
            ctx.moveTo(-1.5, 0);
            ctx.lineTo(0.6, 0);
            ctx.stroke();

            // accents
            ctx.strokeStyle = accent;
            ctx.lineWidth = 0.06;
            for (let i = 0; i < 6; i++) {
                const px = -1.4 + i * 0.24;
                ctx.beginPath();
                ctx.moveTo(px, 0.3);
                ctx.quadraticCurveTo(px - 0.2, 0, px, -0.3);
                ctx.stroke();
            }

            // mandibles
            ctx.fillStyle = mandibleFill;

            ctx.save();
            ctx.translate(1.16, 0.28);
            ctx.rotate(wobble);
            ctx.beginPath();
            ctx.moveTo(-0.04, -0.16);
            ctx.lineTo(-0.04, 0.04);
            ctx.quadraticCurveTo(0.12, 0.06, 0.38, -0.16);
            ctx.closePath();
            ctx.fill();
            ctx.restore();

            ctx.save();
            ctx.translate(1.16, -0.28);
            ctx.rotate(-wobble);
            ctx.beginPath();
            ctx.moveTo(-0.04, 0.16);
            ctx.lineTo(-0.04, -0.04);
            ctx.quadraticCurveTo(0.12, -0.06, 0.38, 0.16);
            ctx.closePath();
            ctx.fill();
            ctx.restore();

            // wings
            ctx.globalAlpha = 0.5;
            const wingFill = F("#ffffff");

            ctx.save();
            ctx.translate(0.4, 0);
            ctx.rotate(wobble + wingBeat + 0.5);
            ctx.fillStyle = wingFill;
            ctx.beginPath();
            ctx.ellipse(0, 0.9, 0.3, 1.2, 0, 0, TAU);
            ctx.fill();
            ctx.restore();

            ctx.save();
            ctx.translate(0.4, 0);
            ctx.rotate(-wobble - wingBeat - 0.5);
            ctx.fillStyle = wingFill;
            ctx.beginPath();
            ctx.ellipse(0, -0.9, 0.3, 1.2, 0, 0, TAU);
            ctx.fill();
            ctx.restore();

            ctx.save();
            ctx.translate(0.4, 0);
            ctx.rotate(wobble - 0.17);
            ctx.fillStyle = wingFill;
            ctx.beginPath();
            ctx.ellipse(0, 0.9, 0.3, 1.2, 0, 0, TAU);
            ctx.fill();
            ctx.restore();

            ctx.save();
            ctx.translate(0.4, 0);
            ctx.rotate(-wobble + 0.17);
            ctx.fillStyle = wingFill;
            ctx.beginPath();
            ctx.ellipse(0, -0.9, 0.3, 1.2, 0, 0, TAU);
            ctx.fill();
            ctx.restore();

            ctx.globalAlpha = 1;

            // head
            ctx.lineWidth = 0.1;
            ctx.strokeStyle = headStroke;
            ctx.fillStyle = headFill;
            ctx.beginPath();
            ctx.ellipse(0.9, 0, 0.36, 0.4, 0, 0, TAU);
            ctx.fill();
            ctx.stroke();

            // thorax
            ctx.beginPath();
            ctx.ellipse(0.36, 0, 0.54, 0.44, 0, 0, TAU);
            ctx.fill();
            ctx.stroke();
        });
    }
    function drawBarrel(ctx, x, y, r, t) {
        const auraPulse = Math.sin(t * 6) * 0.1;
        withTransform(ctx, x, y, r, () => {
            ctx.globalAlpha = .5;
            ctx.fillStyle = colors.uraniumLime;
            ctx.beginPath();
            ctx.arc(0, 0, 3 + auraPulse, 0, TAU);
            ctx.fill();
            ctx.globalAlpha = 1;

            ctx.lineWidth = 0.1;
            ctx.fillStyle = F(colors.barrelYellow);
            ctx.strokeStyle = FB(colors.barrelYellow, "#000000", 0.15);
            const h1 = 0.61;
            const h2 = 0.92;
            const h3 = 1;
            ctx.beginPath();
            ctx.moveTo(-h2, -h1);
            ctx.lineTo(-h1, -h3);
            ctx.lineTo(h1, -h3);
            ctx.lineTo(h2, -h1);
            ctx.lineTo(h2, h1);
            ctx.lineTo(h1, h3);
            ctx.lineTo(-h1, h3);
            ctx.lineTo(-h2, h1);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(-h2, -h1);
            ctx.lineTo(h2, -h1);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(-h2, h1);
            ctx.lineTo(h2, h1);
            ctx.stroke();

            ctx.fillStyle = F(colors.uraniumLime);
            const w = 0.45;
            const h = 0.85;
            ctx.fillRect(-w / 2, -h / 2, w, h);
            ctx.strokeRect(-w / 2, -h / 2, w, h);

            ctx.fillStyle = FB(colors.barrelYellow, "#000000", 0.15);
            ctx.fillRect(0.6, 0.2, 0.11, 0.25);

            ctx.save();
            ctx.scale(1, -1);
            ctx.fillRect(0.6, 0.2, 0.11, 0.25);
            ctx.restore();

            ctx.save();
            ctx.translate(.5625, 0);
            ctx.scale(0.03, 0.03);
            ctx.fillStyle = F(colors.darkGray);
            ctx.strokeStyle = F(colors.darkGray);
            const symbolPath = new Path2D('M -3.4474 5.5642 c -0.686 -0.427 -1.262 -0.952 -1.747 -1.591 c -0.8 -1.053 -1.246 -2.313 -1.292 -3.65 l -0.007 -0.2 l 2.241 0 l 2.242 0 l 0 0.045 c 0 0.025 0.005 0.089 0.011 0.143 c 0.063 0.583 0.374 1.097 0.855 1.413 l 0.094 0.062 l -0.029 0.051 c -0.725 1.263 -2.204 3.812 -2.213 3.813 c -0.007 0.001 -0.077 -0.038 -0.155 -0.086 z M 2.8466 5.2112 c -0.404 -0.701 -1.969 -3.412 -1.973 -3.419 c -0.002 -0.004 0.033 -0.03 0.077 -0.059 c 0.43 -0.28 0.739 -0.732 0.838 -1.225 c 0.022 -0.11 0.041 -0.269 0.041 -0.34 l 0 -0.045 l 2.242 0 l 2.241 0 l -0.007 0.198 c -0.023 0.649 -0.134 1.264 -0.337 1.857 c -0.452 1.325 -1.323 2.461 -2.494 3.251 c -0.171 0.115 -0.347 0.224 -0.362 0.224 c -0.006 0 -0.125 -0.199 -0.266 -0.442 z M -0.2654 1.3882 c -0.675 -0.094 -1.166 -0.714 -1.096 -1.382 c 0.032 -0.312 0.152 -0.565 0.37 -0.784 c 0.219 -0.218 0.472 -0.338 0.783 -0.37 c 0.36 -0.038 0.734 0.093 1.001 0.35 c 0.469 0.452 0.527 1.168 0.137 1.69 c -0.275 0.368 -0.738 0.56 -1.195 0.496 z M -1.5584 -2.4208 c -1.8 -3.117 -1.726 -2.987 -1.711 -3.001 c 0.024 -0.022 0.325 -0.179 0.494 -0.258 c 0.679 -0.315 1.358 -0.497 2.136 -0.574 c 0.249 -0.024 0.844 -0.024 1.098 0.001 c 0.764 0.073 1.449 0.256 2.121 0.566 c 0.144 0.066 0.464 0.233 0.501 0.261 l 0.022 0.017 l -1.078 1.868 c -0.593 1.028 -1.096 1.899 -1.117 1.935 l -0.038 0.066 l -0.118 -0.058 c -0.204 -0.1 -0.422 -0.163 -0.654 -0.188 c -0.339 -0.037 -0.716 0.032 -1.032 0.188 l -0.116 0.057 l -0.508 -0.88 z')
            ctx.fill(symbolPath);
            ctx.stroke(symbolPath);
            ctx.restore();
        }
        );
    }

    const georgeImg = new Image();
    georgeImg.src = "george.png";

    function drawGeorge(ctx, x, y, r, a) {
        if (!georgeImg.complete || georgeImg.naturalWidth === 0) return;

        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(-a)

        const size = r * 2;
        ctx.drawImage(georgeImg, -size / 2, -size / 2, size, size);

        ctx.restore();
    }

    // -------------------- Fallback --------------------
    function drawFallback(ctx, x, y, r) {
        withTransform(ctx, x, y, r, () => {
            ctx.fillStyle = F(colors.white);
            ctx.beginPath();
            ctx.arc(x, y, 1, 0, TAU);
            ctx.fill();

            ctx.lineWidth = .1;
            ctx.strokeStyle = F(colors.black);
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(1, 0);
            ctx.stroke();
        })
    }

    function drawMobObject(ctx, x, y, r, angle = 0, type) {
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(r, r);
        ctx.rotate(angle);
        switch (type) {
            case "hornetMissile": {
                ctx.lineWidth = 0.15;
                ctx.fillStyle = F(colors.stingerBlack);
                ctx.strokeStyle = F(colors.stingerBlack);
                const x = -.5;

                ctx.beginPath();
                ctx.moveTo(1.55 + x, 0);
                ctx.lineTo(0.25 + x, -0.4);
                ctx.lineTo(0.25 + x, 0.4);
                ctx.closePath();
                ctx.fill();
                ctx.stroke();
                break;
            }
            case "pickaxe": {
                ctx.save();
                ctx.rotate(performance.now() / 50);
                ctx.lineWidth = 0.3;
                ctx.strokeStyle = FB(colors.roachHead, "#000000", 0.15);
                ctx.beginPath();
                ctx.moveTo(-1, 0);
                ctx.lineTo(1, 0);
                ctx.stroke();
                ctx.lineWidth = 0.16;
                ctx.fillStyle = F(colors.rockGray);
                ctx.strokeStyle = FB(colors.rockGray, "#000000", 0.15);

                const angle = Math.PI * (105 / 180);

                ctx.beginPath();

                // Outer curve
                ctx.arc(0, 0, 1, angle, -angle);

                // Inner curve
                ctx.arc(0.9, 0, 1.36, -Math.PI * (135 / 180), Math.PI * (135 / 180), true);

                ctx.closePath();
                ctx.fill();
                ctx.stroke();
                ctx.restore();
                break;
            }
            case "dandelionMissile": {
                ctx.lineWidth = 0.75;
                ctx.strokeStyle = F(colors.darkGray);
                ctx.beginPath();
                ctx.moveTo(0, 0);
                ctx.lineTo(-1.8, 0);
                ctx.stroke();

                ctx.fillStyle = F(colors.white);
                ctx.strokeStyle = FB(colors.white, "#000000", 0.15);
                ctx.lineWidth = 0.3;
                ctx.beginPath();
                ctx.arc(0, 0, 1, 0, TAU);
                ctx.fill();
                ctx.stroke();
                break;
            }
            case "bullet": {
                ctx.lineWidth = 0.3;
                ctx.fillStyle = F(colors.diepBlue);
                ctx.strokeStyle = FB(colors.diepBlue, "#000000", 0.15);
                ctx.beginPath();
                ctx.arc(0, 0, 1, 0, TAU);
                ctx.fill();
                ctx.stroke();
                break;
            }
            default: {
                ctx.fillStyle = F("#111111");
                ctx.beginPath();
                ctx.arc(0, 0, 1, 0, TAU);
                ctx.fill();
                break;
            }
        }

        ctx.restore();
    }

    function drawHpBar(ctx, x, y, r, hp, maxHp, rarity) {
        const w = 45 * Math.pow(1.05, rarity);
        const pct = clamp(maxHp > 0 ? hp / maxHp : 0, 0, 1);

        const startX = x - w / 2;
        const endX = startX + w;
        const yPos = y + r + 12;

        ctx.lineCap = "round";

        // Background line
        ctx.lineWidth = 5;
        ctx.strokeStyle = "#1b1b1b";
        ctx.beginPath();
        ctx.moveTo(startX, yPos);
        ctx.lineTo(endX, yPos);
        ctx.stroke();

        // HP percent line
        ctx.lineWidth = 3;
        ctx.strokeStyle = "#95ff7a";
        ctx.beginPath();
        ctx.moveTo(startX, yPos);
        ctx.lineTo(startX + w * pct, yPos);
        ctx.stroke();

    }
    const petalRarityStatic = {
        0: { name: "Common", color: "#7EEF6D" },
        1: { name: "Uncommon", color: "#FFE65D" },
        2: { name: "Rare", color: "#4C56DB" },
        3: { name: "Epic", color: "#861FDE" },
        4: { name: "Legendary", color: "#DE1F1F" },
        5: { name: "Mythical", color: "#1FDBDE" },
        6: { name: "Ultimate", color: "#FF2B75" },
        7: { name: "Supreme", color: "#2BFFA3" },
        8: { name: "Exotic", color: "#C643FF" },
        9: { name: "Majestic", color: "#FF9B11" },
        10: { name: "Sublime", color: "#222222" }
    };

    function petalRarityBorderColor(rarity = 0) {
        const rr = Number.isFinite(rarity) ? rarity : 0;
        return petalRarityStatic[rr]?.color || "#ffffff";
    }

    function drawPetalCircle(ctx, x, y, r) {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, TAU);
        ctx.fill();
    }

    const yellowHatImg = new Image();
    yellowHatImg.src = "hat.png";

    function drawPetalArt(ctx, typeId, rarity, x, y, radius, opts = {}) {
        ctx.save();

        ctx.translate(x, y);
        ctx.scale(radius, radius);

        switch (typeId) {
            case "basic": {
                ctx.lineWidth = 0.3;
                ctx.fillStyle = F(colors.white);
                ctx.strokeStyle = FB(colors.white, "#000000", 0.15);

                ctx.beginPath();
                ctx.arc(0, 0, 1, 0, TAU);
                ctx.fill();
                ctx.stroke();
                break;
            }
            case "magnet": {
                break;
            }
            case "sponge": {
                ctx.strokeStyle = FB(colors.cumWhite, "#000000", 0.15);
                ctx.fillStyle = F(colors.cumWhite);
                ctx.lineWidth = 0.25;
                drawBumpyPolygon(ctx, 0, 0, 7, 1);
                ctx.fill();
                ctx.stroke();
                break;
            }
            case "fang": {
                ctx.lineWidth = 0.3;
                ctx.fillStyle = F(colors.evilLadybugRed);
                ctx.strokeStyle = FB(colors.evilLadybugRed, "#000000", 0.15);

                ctx.beginPath();

                ctx.moveTo(0, -1.25);

                ctx.lineTo(0.65, -0.35);
                ctx.arcTo(1.25, 0, 0.65, 0.35, 0.35);

                ctx.lineTo(0, 1.25);

                ctx.lineTo(-0.65, 0.35);
                ctx.arcTo(-1.25, 0, -0.65, -0.35, 0.35);

                ctx.closePath();
                ctx.fill();
                ctx.stroke();
                break;
            }
            case "corn": {
                ctx.save();
                ctx.scale(1 / 8, 1 / 8);
                const path = new Path2D("m 7.07899,0 c 0,4.59072 -3.04957,8.31223 -6.81141,8.31223 -1.66651,0 -4.59798,-0.73036 -7.34657,-1.9431 2.73976,-1.18763 3.55202,-3.59394 3.55202,-6.36913 0,-2.77519 -0.81226,-5.1815 -3.55201,-6.36913 2.74859,-1.21274 5.68006,-1.9431 7.34657,-1.9431 3.76184,0 6.81141,3.72151 6.81141,8.31223 z");
                ctx.lineWidth = 2.4;
                ctx.fillStyle = F(colors.honeyGold);
                ctx.strokeStyle = FB(colors.honeyGold, "#000000", 0.15);
                ctx.fill(path);
                ctx.stroke(path);
                ctx.restore();
                break;
            }
            case "mandible": {
                const path = new Path2D("M 0.2641 -0.1146 c -0.0077 0.7531 -0.531 1.5688 -0.531 1.5688 c 0 0 0.0748 -0.5509 0.0854 -0.7711 c 0.0079 -0.165 0.0088 -0.4208 0.0088 -0.4208 c 0 0 0.1472 -0.1861 0.1472 -0.3768 c 0 -0.3047 -0.2889 -0.2976 -0.2889 -0.2976 c 0 0 0.2908 -0.0848 0.2858 -0.3818 c -0.0066 -0.3931 -0.178 -0.6602 -0.178 -0.6602 c 0 0 0.4827 0.152 0.4706 1.3395 z");
                ctx.lineWidth = 0.1;
                ctx.fillStyle = F(colors.roachHead);
                ctx.strokeStyle = FB(colors.roachHead, "#000000", 0.15);
                ctx.fill(path);
                ctx.stroke(path);
                break;
            }
            case "glass": {
                ctx.globalAlpha = 1;
                ctx.lineWidth = 0.3;
                ctx.fillStyle = F(colors.white);
                ctx.strokeStyle = FB(colors.white, "#000000", 0.15);

                ctx.beginPath();
                drawPolygon(ctx, 0, 0, 5, 1, 0, 1, 1);
                ctx.globalAlpha = 0.5;
                ctx.fill();
                ctx.globalAlpha = 1;
                ctx.stroke();
                break;
            }
            case "orange": {
                ctx.lineWidth = 0.3;
                ctx.fillStyle = F(colors.orange);
                ctx.strokeStyle = FB(colors.orange, "#000000", 0.15);
                ctx.beginPath();
                ctx.arc(0, 0, 1, 0, TAU);
                ctx.fill();
                ctx.stroke();
                const path = new Path2D("M -0.6308 -1.0834 c 0.2075 -0.1113 0.3775 -0.0784 0.4338 -0.0447 c 0.1532 0.0917 -0.0715 0.1839 -0.0715 0.1839 c 0 0 0.1296 0.0357 0.1001 0.1585 c -0.0142 0.0592 -0.1449 0.1263 -0.3793 0.0062 c -0.078 -0.04 -0.3117 0.0709 -0.3117 0.0709 c 0.0001 -0.0003 0.0886 -0.2997 0.2286 -0.3747 z");
                ctx.fillStyle = F(colors.leafGreen);
                ctx.strokeStyle = FB(colors.leafGreen, "#000000", 0.15);
                ctx.fill(path);
                ctx.stroke(path);
                break;
            }
            case "antennae": {
                ctx.save();
                ctx.rotate(-Math.PI / 2);
                ctx.scale(2.75, 2.75);
                ctx.translate(-1, 0);
                ctx.lineWidth = .05;
                ctx.fillStyle = ctx.strokeStyle = F(colors.stingerBlack);
                ctx.beginPath();
                // upper curve
                ctx.moveTo(0.85, 0.16);
                ctx.quadraticCurveTo(1.36, 0.18, 1.68, 0.49);
                ctx.quadraticCurveTo(1.26, 0.30, 0.85, 0.16);
                // lower curve (mirrored)
                ctx.moveTo(0.85, -0.16);
                ctx.quadraticCurveTo(1.36, -0.18, 1.68, -0.49);
                ctx.quadraticCurveTo(1.26, -0.30, 0.85, -0.16);
                ctx.fill();
                ctx.stroke();
                ctx.restore();
                break;
            }
            case "missile": {
                ctx.save();
                ctx.scale(1.25, 1.25);
                ctx.lineWidth = 0.15;
                ctx.fillStyle = F(colors.stingerBlack);
                ctx.strokeStyle = F(colors.stingerBlack);
                const x = -.5;

                ctx.beginPath();
                ctx.moveTo(1.55 + x, 0);
                ctx.lineTo(0.25 + x, -0.4);
                ctx.lineTo(0.25 + x, 0.4);
                ctx.closePath();
                ctx.fill();
                ctx.stroke();
                ctx.restore();
                break;
            }
            case "wing": {
                ctx.lineWidth = 0.16;
                ctx.fillStyle = F(colors.white);
                ctx.strokeStyle = FB(colors.white, "#000000", 0.15);

                const angle = Math.PI * (105 / 180);

                ctx.beginPath();

                // Outer curve
                ctx.arc(0, 0, 1, angle, -angle);

                // Inner curve
                ctx.arc(0.9, 0, 1.36, -Math.PI * (135 / 180), Math.PI * (135 / 180), true);

                ctx.closePath();
                ctx.fill();
                ctx.stroke();
                break;
            }
            case "pincer": {
                ctx.lineWidth = 0.3;
                ctx.fillStyle = F(colors.stingerBlack);
                ctx.strokeStyle = FB(colors.stingerBlack, "#000000", 0.15);

                ctx.save();
                ctx.translate(-.65, 0);
                ctx.scale(1.7, 2);

                ctx.beginPath();
                ctx.moveTo(-0.1, 0);
                ctx.quadraticCurveTo(0, 0.65, 0.5, 0);
                ctx.quadraticCurveTo(0, 0.325, -0.1, 0);
                ctx.fill();
                ctx.stroke();

                ctx.restore();
                break;
            }
            case "rice": {
                ctx.lineWidth = 1;
                ctx.strokeStyle = FB(colors.white, "#000000", 0.15);
                ctx.beginPath();
                ctx.moveTo(0, 1);
                ctx.quadraticCurveTo(0.5, 0, 0, -1);
                ctx.stroke();

                ctx.lineWidth = .5;
                ctx.strokeStyle = F(colors.white);
                ctx.beginPath();
                ctx.moveTo(0, 1);
                ctx.quadraticCurveTo(0.5, 0, 0, -1);
                ctx.stroke();
                break;
            }
            case "hornetEgg":
            case "antEgg": {
                ctx.lineWidth = 0.3;
                ctx.fillStyle = F(colors.cumWhite);
                ctx.strokeStyle = FB(colors.cumWhite, "#000000", 0.15);

                ctx.beginPath();
                ctx.arc(0, 0, 1, 0, TAU);
                ctx.fill();
                ctx.stroke();
                break;
            }
            case "beetleEgg": {
                ctx.lineWidth = 0.3;
                ctx.fillStyle = F(colors.cumWhite);
                ctx.strokeStyle = FB(colors.cumWhite, "#000000", 0.15);

                ctx.beginPath();
                ctx.ellipse(0, 0, 1, 1.25, 0, 0, TAU);
                ctx.fill();
                ctx.stroke();
                break;
            }
            case "jellyfishEgg": {
                ctx.lineWidth = 0.3;
                ctx.fillStyle = F(colors.jelly);
                ctx.strokeStyle = FB(colors.jelly, "#000000", 0.15);

                ctx.beginPath();
                ctx.arc(0, 0, 1, 0, TAU);
                ctx.globalAlpha = .5;
                ctx.fill();
                ctx.globalAlpha = 1;
                ctx.stroke();
                break;
            }
            case "georgeEgg": {
                if (!yellowHatImg.complete || yellowHatImg.naturalWidth === 0) return;

                ctx.drawImage(yellowHatImg, -2.5, -2.5, 5, 5);
                break;
            }
            case "yinYang": {
                ctx.lineWidth = 0.15;
                ctx.fillStyle = F(colors.white);
                ctx.strokeStyle = FB(colors.white, "#000000", 0.15);
                ctx.lineCap = "butt";
                ctx.beginPath();
                ctx.arc(0, 0, 1, 0, Math.PI);
                ctx.fill();
                ctx.stroke();

                ctx.fillStyle = F(colors.darkGray);
                ctx.strokeStyle = FB(colors.darkGray, "#000000", 0.15);
                ctx.beginPath();
                ctx.arc(0, 0, 1, 0, Math.PI, true);
                ctx.fill();
                ctx.stroke();

                ctx.strokeStyle = FB(colors.white, "#000000", 0.15);
                ctx.beginPath();
                ctx.arc(-0.5, 0, 0.5, 0, Math.PI);
                ctx.fill();
                ctx.stroke();

                ctx.fillStyle = F(colors.white);
                ctx.strokeStyle = FB(colors.white, "#000000", 0.15);
                ctx.beginPath();
                ctx.arc(0.5, 0, 0.5, 0, Math.PI, true);
                ctx.fill();
                ctx.stroke();

                ctx.lineCap = "round";
                break;
            }
            case "bubble": {
                ctx.lineWidth = 0.15;
                ctx.strokeStyle = F(colors.bubbleGrey);
                ctx.globalAlpha = 0.85;
                ctx.beginPath();
                ctx.arc(0, 0, 1, 0, TAU);
                ctx.stroke();
                ctx.fillStyle = F(colors.bubbleGrey);
                ctx.globalAlpha = 0.25;
                ctx.fill();

                ctx.fillStyle = F(colors.white);
                ctx.beginPath();
                ctx.arc(.35, .35, .25, 0, TAU);
                ctx.fill();
                ctx.globalAlpha = 1;
                break;
            }
            case "heavy": {
                ctx.lineWidth = 0.18;
                ctx.strokeStyle = F(colors.stingerBlack);
                ctx.beginPath();
                ctx.arc(0, 0, 1, 0, TAU);
                ctx.stroke();
                ctx.fillStyle = F(colors.lighterBlack);
                ctx.fill();

                ctx.fillStyle = F(colors.white);
                ctx.beginPath();
                ctx.arc(.35, .35, .25, 0, TAU);
                ctx.fill();
                break;
            }
            case "pollen": {
                ctx.lineWidth = 0.4;
                ctx.fillStyle = F(colors.pollenGold);
                ctx.strokeStyle = FB(colors.pollenGold, "#000000", 0.15);

                ctx.beginPath();
                ctx.arc(0, 0, 1, 0, TAU);
                ctx.fill();
                ctx.stroke();
                break;
            }
            case "sawblade": {
                const now = performance.now() * 0.001;

                const cycle = 1.25;
                const p = (now % cycle) / cycle;

                // 0 → 1 extremely fast, then slowly falls back
                const accel = p < 0.22
                    ? p / 0.22
                    : 1 - ((p - 0.22) / 0.78);

                const eased = Math.max(0, accel);
                const speedPulse = Math.pow(eased, 0.35) * Math.pow(1 - p, 0.15);

                const t = now * 1.2 + speedPulse * 4.5;
                ctx.save();
                ctx.rotate(t);
                ctx.lineWidth = 0.11;
                const color = blendHex(colors.mecha, "#000000", 0.15);
                ctx.fillStyle = F(color);
                ctx.strokeStyle = FB(color, "#000000", 0.1);

                const r = 1.1;
                const teeth = 16;
                const innerR = r * 0.85;
                const outerR = r;
                const holeR = r * 0.24;

                ctx.beginPath();

                // Outer sawblade shape
                for (let i = 0; i < teeth; i++) {
                    const baseA = (Math.PI * 2 * i) / teeth;
                    const nextA = (Math.PI * 2 * (i + 1)) / teeth;

                    const tipA = baseA + (nextA - baseA) * 1.22;
                    const rootA = baseA + (nextA - baseA) * 0.18;

                    const rootX = Math.cos(rootA) * innerR;
                    const rootY = Math.sin(rootA) * innerR;

                    const tipX = Math.cos(tipA) * outerR;
                    const tipY = Math.sin(tipA) * outerR;

                    if (i === 0) ctx.moveTo(rootX, rootY);
                    else ctx.lineTo(rootX, rootY);

                    ctx.lineTo(tipX, tipY);
                }

                ctx.closePath();

                // Inner hole path
                ctx.moveTo(holeR, 0);
                ctx.arc(0, 0, holeR, 0, Math.PI * 2, true);
                ctx.closePath();

                // Fill with actual cutout hole
                ctx.fill("evenodd");
                ctx.stroke();

                ctx.restore();
                break;
            }
            case "faster": {
                ctx.lineWidth = 0.4;
                ctx.fillStyle = F(colors.cumWhite);
                ctx.strokeStyle = FB(colors.cumWhite, "#000000", 0.15);

                ctx.beginPath();
                ctx.arc(0, 0, 1, 0, TAU);
                ctx.fill();
                ctx.stroke();
                break;
            }
            case "landmine": {
                ctx.lineWidth = 0.225;
                ctx.fillStyle = F(colors.mecha);
                ctx.strokeStyle = FB(colors.mecha, "#000000", 0.15);

                ctx.beginPath();
                ctx.arc(0, 0, 1, 0, TAU);
                ctx.fill();
                ctx.stroke();

                ctx.lineWidth = 0.125;
                ctx.beginPath();
                ctx.moveTo(-1, 0);
                ctx.lineTo(1, 0);
                ctx.stroke();

                ctx.lineWidth = 0.225;
                ctx.fillStyle = F("#ee0000");
                ctx.strokeStyle = FB("#ee0000", "#000000", 0.15);
                ctx.beginPath();
                ctx.arc(0, 0, .125, 0, TAU);
                ctx.fill();
                ctx.stroke();
                break;
            }
            case "leaf": {
                ctx.save();
                ctx.rotate(0.3);
                ctx.lineWidth = 0.23;
                ctx.fillStyle = F(colors.leafGreen);
                ctx.strokeStyle = FB(colors.leafGreen, "#000000", 0.15);
                const path = new Path2D("M -0.4359 -0.413 c 0.6915 -0.3445 1.2585 -0.2428 1.446 -0.1385 c 0.5106 0.2839 -0.2383 0.5692 -0.2383 0.5692 c 0 0 0.4319 0.1106 0.3335 0.4908 c -0.0474 0.1832 -0.4829 0.3911 -1.2642 0.0193 c -0.2599 -0.1237 -1.039 0.2195 -1.039 0.2195 c 0.0003 -0.0009 0.2954 -0.9278 0.762 -1.1602 z");

                ctx.beginPath();
                ctx.fill(path);
                ctx.stroke(path);

                ctx.beginPath();
                ctx.moveTo(-.04, 0);
                ctx.lineTo(1.3, .01);
                ctx.quadraticCurveTo(1.5, 0.2, 1.75, 0.2);
                ctx.stroke();
                ctx.restore();
                break;
            }
            case "maple": {
                ctx.save();
                ctx.rotate(0.3);
                ctx.lineWidth = 0.13;
                ctx.fillStyle = F(colors.ladybugRed);
                ctx.strokeStyle = FB(colors.ladybugRed, "#000000", 0.15);
                const path = new Path2D("m -0.054 1.218 l 0.027 -0.5178 a 0.057 0.057 90 0 0 -0.0666 -0.0588 l -0.5154 0.0906 l 0.0696 -0.192 a 0.039 0.039 90 0 0 -0.012 -0.0438 l -0.5646 -0.4572 l 0.1272 -0.0594 a 0.039 0.039 90 0 0 0.0204 -0.0474 l -0.1116 -0.3432 l 0.3252 0.069 a 0.039 0.039 90 0 0 0.0438 -0.0228 l 0.063 -0.1482 l 0.2538 0.2724 a 0.039 0.039 90 0 0 0.0666 -0.0342 l -0.1224 -0.6312 l 0.1962 0.1134 a 0.039 0.039 90 0 0 0.0546 -0.0162 l 0.1992 -0.3912 l 0.1992 0.3912 a 0.039 0.039 90 0 0 0.0546 0.0162 l 0.1962 -0.1134 l -0.1224 0.6312 a 0.039 0.039 90 0 0 0.0666 0.0342 l 0.2538 -0.2724 l 0.063 0.1482 a 0.039 0.039 90 0 0 0.0438 0.0228 l 0.3252 -0.069 l -0.1116 0.3432 a 0.039 0.039 90 0 0 0.0204 0.0474 l 0.1272 0.0594 l -0.5646 0.4572 a 0.039 0.039 90 0 0 -0.012 0.0438 l 0.0696 0.192 l -0.5154 -0.0906 a 0.057 0.057 90 0 0 -0.0666 0.0588 l 0.027 0.5178 z");

                ctx.beginPath();
                ctx.fill(path);
                ctx.stroke(path);
                ctx.restore();
                break;
            }
            case "rock": {
                ctx.lineWidth = 0.3;
                ctx.fillStyle = F(colors.rockGray);
                ctx.strokeStyle = FB(colors.rockGray, "#000000", 0.15);

                ctx.beginPath();
                polygonPath(ctx, 5, 1, 0, 1, 1);
                ctx.closePath();
                ctx.fill();
                ctx.stroke();
                break;
            }
            case "cactus": {
                const radius = 1.2;
                const outerR = 1.15;
                const innerR = 0.72;
                const points = 8;

                // Outer cactus badge
                ctx.lineWidth = 0.2;
                ctx.fillStyle = F(colors.cactusGreen);
                ctx.strokeStyle = FB(colors.cactusGreen, "#000000", 0.12);

                ctx.beginPath();
                const sides = 8;

                for (let i = 0; i <= sides; i++) {
                    // Calculate the angle for each vertex (use same paramization so shape matches thorns)
                    const angle = (i / sides) * 2 * Math.PI;

                    // Calculate the vertex position
                    const x = Math.cos(angle) * radius;
                    const y = Math.sin(angle) * radius;

                    if (i === 0) {
                        // Move to the first vertex
                        ctx.moveTo(x, y);
                    } else {
                        // Calculate the midpoint between the current and previous vertex
                        const prevAngle = ((i - 1) / sides) * 2 * Math.PI;
                        const midX =
                            Math.cos(prevAngle + (angle - prevAngle) / 2) * radius * 0.8; // Bulge inward
                        const midY =
                            Math.sin(prevAngle + (angle - prevAngle) / 2) * radius * 0.8; // Bulge inward

                        // Draw a quadratic curve
                        ctx.quadraticCurveTo(midX, midY, x, y);
                    }
                }

                ctx.closePath();
                ctx.fill();
                ctx.stroke();

                // Inner light circle
                ctx.lineWidth = 0;
                ctx.fillStyle = F(colors.cactusLightGreen);

                ctx.beginPath();
                ctx.arc(0, 0, 0.66, 0, Math.PI * 2);
                ctx.fill();

                break;
            }
            case "rose": {
                ctx.lineWidth = 0.3 * (4 / 3);
                ctx.fillStyle = F(colors.rosePink);
                ctx.strokeStyle = FB(colors.rosePink, "#000000", 0.15);

                ctx.beginPath();
                ctx.arc(0, 0, 1, 0, TAU);
                ctx.fill();
                ctx.stroke();
                break;
            }
            case "stinger": {
                ctx.lineWidth = 0.3;
                ctx.fillStyle = F(colors.stingerBlack);
                ctx.strokeStyle = FB(colors.stingerBlack, "#000000", 0.15);
                drawPolygonPath(ctx, 3, 1.5, TAU / 3 * 2, 1, 1);
                ctx.fill();
                ctx.stroke();
                break;
            }
            case "sand": {
                ctx.lineWidth = 0.6;
                ctx.fillStyle = F(colors.sandGold);
                ctx.strokeStyle = FB(colors.sandGold, "#000000", 0.15);
                drawPolygonPath(ctx, 6, 1.5, TAU / 3 * 2, 1, 1);
                ctx.fill();
                ctx.stroke();
                break;
            }
            case "dust": {
                ctx.globalAlpha = 0.5;
                ctx.fillStyle = F(colors.darkGray);
                drawPolygonPath(ctx, 6, 1.5, TAU / 3 * 2, 1, 0.9);
                ctx.fill();
                ctx.globalAlpha = 1;
                break;
            }
            case "pickaxe": {
                ctx.lineWidth = 0.3;
                ctx.strokeStyle = FB(colors.roachHead, "#000000", 0.15);
                ctx.beginPath();
                ctx.moveTo(-1, 0);
                ctx.lineTo(1, 0);
                ctx.stroke();
                ctx.lineWidth = 0.16;
                ctx.fillStyle = F(colors.rockGray);
                ctx.strokeStyle = FB(colors.rockGray, "#000000", 0.15);

                const angle = Math.PI * (105 / 180);

                ctx.beginPath();

                // Outer curve
                ctx.arc(0, 0, 1, angle, -angle);

                // Inner curve
                ctx.arc(0.9, 0, 1.36, -Math.PI * (135 / 180), Math.PI * (135 / 180), true);

                ctx.closePath();
                ctx.fill();
                ctx.stroke();
                break;
            }
            default: {
                ctx.lineWidth = 0.3;
                ctx.fillStyle = F(colors.white);
                ctx.strokeStyle = FB(colors.white, "#000000", 0.15);

                ctx.beginPath();
                ctx.arc(0, 0, 1, 0, TAU);
                ctx.fill();
                ctx.stroke();
                break;
            }
        }
        ctx.restore();
    }

    function drawPetalArtFlash(ctx, petal, x, y, size, opts = {}) {
        if (!petal) return;

        const id = opts.flashId ?? petal.flashId ?? petal.id ?? null;
        const hp = petal.hp ?? null;

        _flashA = computeDamageFlash(id, hp);

        const angle =
            opts.angle ??
            petal.spinAngle ??
            petal.angle ??
            0;

        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(angle);

        const deathP = petal._deathProgress ?? null;

        if (deathP != null) {
            const k = clamp(deathP, 0, 1);

            const deathScale = 1 + k * 0.85;
            ctx.scale(deathScale, deathScale);

            ctx.globalAlpha *= 1 - k;
            _deathA = k;
        }

        drawPetalArt(
            ctx,
            petal.typeId,
            petal.rarity ?? 0,
            0,
            0,
            size,
            opts
        );

        ctx.restore();

        _flashA = 0;
        _deathA = 0;
    }

    function drawPetalArtRotated(ctx, typeId, rarity, x, y, size, angle = 0, opts = {}) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(angle);

        drawPetalArt(
            ctx,
            typeId,
            rarity ?? 0,
            0,
            0,
            size,
            opts
        );

        ctx.restore();
    }

    const Render = {
        drawMob(ctx, mob, x, y, r) {
            const t = nowSec();

            const vx = mob.vx || 0;
            const vy = mob.vy || 0;
            const speed = Math.hypot(vx, vy);
            const animTime = t * (0.8 + speed * ANIM_SPEED_SCALE);

            ctx.lineJoin = "round";
            ctx.lineCap = "round";

            const id = mob.id;
            if (id != null) {
                const prevHp = lastHpById.get(id);
                if (prevHp != null && mob.hp != null && mob.hp < prevHp) {
                    flashEndById.set(id, t + FLASH_DURATION);
                }
                if (mob.hp != null) lastHpById.set(id, mob.hp);
            }

            // Compute flash alpha (fades out)
            let flashAlpha = 0;
            if (id != null) {
                const end = flashEndById.get(id) || 0;
                const left = end - t;
                if (left > 0) {
                    const k = clamp(left / FLASH_DURATION, 0, 1); // 1 -> 0
                    flashAlpha = k * FLASH_STRENGTH;
                } else if (end !== 0) {
                    flashEndById.delete(id); // cleanup
                }
            }

            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(mob.angle || 0);

            // death animation progress, 0..1
            const deathP = mob._deathProgress ?? null;

            if (deathP != null) {
                const k = clamp(deathP, 0, 1);

                // very quick grow
                const deathScale = 1 + k * 0.85;
                ctx.scale(deathScale, deathScale);

                // fade out near instantly
                ctx.globalAlpha *= 1 - k;

                // make all F()/FB() colors wash toward white
                _deathA = k;
            }

            // set per-mob flash amount for the helper functions
            _flashA = flashAlpha;

            // Draw the mob normally first, then draw the flash on top so it doesn't get obscured by the mob's own pixels.
            let out;
            switch (mob.type) {
                // pass the adjusted animation time to the drawing helpers so they
                // can run faster when the mob is moving quickly
                //must start with the best mob obv
                case "george": out = drawGeorge(ctx, 0, 0, r, mob.angle); break;
                case "demon": out = drawDemon(ctx, 0, 0, r, animTime); break;
                case "stinkbug": out = drawStinkbug(ctx, 0, 0, r, animTime); break;
                case "ant": out = drawWorkerAnt(ctx, 0, 0, r, animTime); break;
                case "mechaAnt": out = drawMechaTermite(ctx, 0, 0, r, animTime); break;
                case "beetle": out = drawBeetle(ctx, 0, 0, r, animTime, mob.faction); break;
                case "beetle_hel": out = drawScawwyBeetle(ctx, 0, 0, r, animTime); break;
                case "mechaBeetle": out = drawMechaBeetle(ctx, 0, 0, r, animTime); break;
                case "rockMob": out = drawRockMob(ctx, 0, 0, r, mob.randoms, mob.rarity); break;
                case "bubble": out = drawBubble(ctx, 0, 0, r); break;
                case "jellyfish": out = drawJellyfish(ctx, 0, 0, r, animTime, mob.faction); break;
                case "antGuard": out = drawGuardAnt(ctx, 0, 0, r, animTime, mob.faction); break;
                case "queenAnt": out = drawQueenAnt(ctx, 0, 0, r, animTime); break;
                case "ladybug": out = drawLadybug(ctx, 0, 0, r, mob.randoms, mob.rarity, colors.ladybugRed, colors.darkGray); break;
                case "centipede": out = drawCentipede(ctx, 0, 0, r, animTime, colors.peaGreen, mob.chainPrevId); break;
                case "centipede_evil": out = drawCentipede(ctx, 0, 0, r, animTime, colors.beetlePurple, mob.chainPrevId); break;
                case "centipede_hel": out = drawHelCentipede(ctx, 0, 0, r, animTime, mob.chainPrevId); break;
                case "centipedeDesert": out = drawCentipede(ctx, 0, 0, r, animTime, colors.sand, mob.chainPrevId); break;
                case "hornet": out = drawHornet(ctx, 0, 0, r, animTime, mob.faction); break;
                case "hornet_miner": out = drawHornetMiner(ctx, 0, 0, r, animTime); break;
                case "wasp": out = drawWasp(ctx, 0, 0, r, animTime); break;
                case "wasp_hel": out = drawHelWasp(ctx, 0, 0, r, animTime, mob.rarity); break;
                case "mechaWasp": out = drawMechaWasp(ctx, 0, 0, r, animTime); break;
                case "bee": out = drawBee(ctx, 0, 0, r, animTime); break;
                case "beeQueen": out = drawBeeQueen(ctx, 0, 0, r, animTime); break;
                case "antBaby": out = drawBabyAnt(ctx, 0, 0, r, animTime); break;
                case "bumblebee": out = drawBumblebee(ctx, 0, 0, r, animTime); break;
                case "cactus": out = drawCactusMob(ctx, 0, 0, r, mob.randoms, mob.rarity); break;
                case "scorpion": out = drawScorpion(ctx, 0, 0, r, animTime); break;
                case "fly": out = drawFly(ctx, 0, 0, r, animTime); break;
                case "ladybugShiny": out = drawLadybug(ctx, 0, 0, r, mob.randoms, mob.rarity, colors.shinyLadybugGold, colors.darkGray); break;
                case "sandstorm": out = drawStorm(ctx, 0, 0, r, animTime); break;
                case "garbage": out = drawGarbage(ctx, 0, 0, r, mob.randoms); break;
                case "spider": out = drawSpider(ctx, 0, 0, r, animTime); break;
                case "mosquito": out = drawMosquito(ctx, 0, 0, r, animTime); break;
                case "lovebug": out = drawLovebug(ctx, 0, 0, r, animTime); break;
                case "clam": out = drawClam(ctx, 0, 0, r); break;
                case "beeEgg": out = drawEgg(ctx, 0, 0, r, colors.beeYellow); break;
                case "antEgg": out = drawEgg(ctx, 0, 0, r, colors.cumWhite); break;
                case "stalagmite": out = drawStalagmite(ctx, 0, 0, r, mob.randoms, mob.rarity); break;
                case "stonefly": out = drawStonefly(ctx, 0, 0, r, animTime); break;
                case "pillbug": out = drawPillBug(ctx, 0, 0, r, animTime); break;
                case "milipede": out = drawMilipede(ctx, 0, 0, r, animTime, colors.peaGreen, mob.chainPrevId); break;
                case "mite": out = drawMite(ctx, 0, 0, r, animTime); break;
                case "dandelion": out = drawDandysWorld(ctx, 0, 0, r); break;
                case "antHole": out = drawHole(ctx, 0, 0, r, colors.antHole); break;
                case "crab": out = drawCrab(ctx, 0, 0, r, animTime); break;
                case "leech": out = drawLeech(ctx, mob, x, y, r, animTime); break;
                case "starfish": out = drawStarfish(ctx, 0, 0, r, animTime, mob.hp / mob.maxHp); break;
                case "aphid": out = drawAphid(ctx, 0, 0, r, animTime); break;
                case "silverfish": out = drawSilverfish(ctx, 0, 0, r, animTime); break;
                case "fleshPillar": out = drawFleshPillar(ctx, 0, 0, r, mob.randoms, mob.rarity, animTime); break;
                case "sponge": out = drawSponge(ctx, 0, 0, r, mob.randoms); break;
                case "moth": out = drawMoth(ctx, 0, 0, r, animTime); break;
                case "roach": out = drawRoach(ctx, 0, 0, r, animTime); break;
                case "worm": out = drawWorm(ctx, mob, x, y, r, animTime); break;
                case "ladybug_dark": out = drawLadybug(ctx, 0, 0, r, mob.randoms, mob.rarity, colors.evilLadybugRed, colors.ladybugRed); break;
                case "digger": out = drawDigger(ctx, 0, 0, r, animTime, mob.angle); break;
                case "tank": out = drawTank(ctx, 0, 0, r); break;
                case "mayfly": out = drawMayfly(ctx, 0, 0, r, animTime); break;
                case "lilypad": out = drawLilypad(ctx, 0, 0, r); break;
                case "rat": out = drawRat(ctx, 0, 0, r, animTime); break;
                case "dragonfly": out = drawDragonfly(ctx, 0, 0, r, animTime); break;
                case "barrel": out = drawBarrel(ctx, 0, 0, r, animTime); break;
                case "yellowjacket": out = drawYellowjacket(ctx, 0, 0, r, animTime); break;
                default: out = drawFallback(ctx, 0, 0, r); break;
            }

            // IMPORTANT: reset so UI/text/etc doesn't get “mysteriously” tinted
            _flashA = 0;
            _deathA = 0;

            ctx.restore();
            return out;
        },
        drawMobObject(ctx, o, x, y, r) {
            const t = nowSec();

            // Use a separate key so mob id 5 and mobObject id 5 don't share flash state.
            const id = o?.id != null ? `obj:${o.id}` : null;

            // Detect damage by comparing HP to last frame.
            if (id != null) {
                const prevHp = lastHpById.get(id);

                if (prevHp != null && o.hp != null && o.hp < prevHp) {
                    flashEndById.set(id, t + FLASH_DURATION);
                }

                if (o.hp != null) {
                    lastHpById.set(id, o.hp);
                }
            }

            // Compute flash fade.
            let flashAlpha = 0;

            if (id != null) {
                const end = flashEndById.get(id) || 0;
                const left = end - t;

                if (left > 0) {
                    const k = clamp(left / FLASH_DURATION, 0, 1);
                    flashAlpha = k * FLASH_STRENGTH;
                } else if (end !== 0) {
                    flashEndById.delete(id);
                }
            }

            _flashA = flashAlpha;

            drawMobObject(ctx, x, y, r, o.angle ?? 0, o.type);

            // Reset so UI/other renders don't become accidentally red.
            _flashA = 0;
        },
        drawHpBar,
        drawPetalArt,
        drawPetalArtFlash,
        drawPetalArtRotated,
        drawPlayerFlower
    };

    window.Render = Render;
})();
