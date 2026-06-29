const express = require("express");
const { Route, Bus } = require("../models");
const { requireRole } = require("../middleware/auth");
const { redisClient } = require("../services/redisService");

const router = express.Router();

// GET stops near a coordinate
router.get("/stops/nearby", async (req, res, next) => {
  try {
    const { lat, lon, radius = 500 } = req.query;
    const routes = await Route.find({ isActive: true });

    const nearbyStops = [];
    const R = 6371000; // Earth radius in meters

    for (const route of routes) {
      for (const stop of route.stops) {
        const dLat = ((stop.latitude - parseFloat(lat)) * Math.PI) / 180;
        const dLon = ((stop.longitude - parseFloat(lon)) * Math.PI) / 180;
        const a =
          Math.sin(dLat / 2) ** 2 +
          Math.cos((parseFloat(lat) * Math.PI) / 180) *
            Math.cos((stop.latitude * Math.PI) / 180) *
            Math.sin(dLon / 2) ** 2;
        const distance = R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

        if (distance <= parseFloat(radius)) {
          nearbyStops.push({
            stop,
            routeId: route._id,
            routeNumber: route.routeNumber,
            routeName: route.name,
            color: route.color,
            distance: Math.round(distance),
          });
        }
      }
    }

    nearbyStops.sort((a, b) => a.distance - b.distance);
    res.json({ stops: nearbyStops });
  } catch (e) {
    next(e);
  }
});

// GET all routes
router.get("/", async (req, res, next) => {
  try {
    const { active } = req.query;
    const filter = active !== undefined ? { isActive: active === "true" } : {};
    const routes = await Route.find(filter).select("-polyline");
    res.json({ routes, count: routes.length });
  } catch (e) {
    next(e);
  }
});

// GET route by ID with live buses
router.get("/:id", async (req, res, next) => {
  try {
    const route = await Route.findById(req.params.id).populate(
      "activeBuses",
      "busNumber status",
    );
    if (!route) return res.status(404).json({ error: "Route not found" });

    // Get live locations for buses on this route
    const activeBusIds = await redisClient.smembers("active_buses");
    const liveBuses = [];
    for (const busId of activeBusIds) {
      const info = await redisClient.hgetall(`bus:${busId}:info`);
      if (info?.routeId === req.params.id) {
        const loc = await redisClient.get(`bus:location:${busId}`);
        if (loc) liveBuses.push(JSON.parse(loc));
      }
    }

    res.json({ route, liveBuses });
  } catch (e) {
    next(e);
  }
});

// POST create route
router.post("/", requireRole("admin"), async (req, res, next) => {
  try {
    const route = await Route.create(req.body);
    res.status(201).json({ route });
  } catch (e) {
    next(e);
  }
});

// PUT update route
router.put("/:id", requireRole("admin"), async (req, res, next) => {
  try {
    const route = await Route.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true,
    });
    if (!route) return res.status(404).json({ error: "Route not found" });
    res.json({ route });
  } catch (e) {
    next(e);
  }
});

// DELETE route
router.delete("/:id", requireRole("admin"), async (req, res, next) => {
  try {
    await Route.findByIdAndDelete(req.params.id);
    res.json({ message: "Route deleted" });
  } catch (e) {
    next(e);
  }
});

module.exports = router;
