const express = require("express");
const cors = require("cors");
const rateLimit = require("express-rate-limit");
require("dotenv").config();
const { GoogleGenerativeAI } = require("@google/generative-ai");

const app = express();
app.use(cors({ origin: ["http://localhost:5173", "https://ai-travel-planner-sixblue.vercel.app"] }));
app.use(express.json());

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: { error: "Too many requests, please try again later." },
});
app.use("/api/", limiter);

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

const AI_PROMPT = `Generate a travel plan for {location} for {totalDays} days for {traveler} with a {budget} budget.
Return ONLY a valid JSON object with this exact structure:
{
  "hotels": [
    {
      "HotelName": "",
      "HotelAddress": "",
      "Price": "",
      "Rating": "",
      "Description": ""
    }
  ],
  "itinerary": [
    {
      "Day": 1,
      "plan": [
        {
          "PlaceName": "",
          "PlaceDetails": "",
          "TicketPricing": "",
          "TimeToTravel": "",
          "BestTimeToVisit": ""
        }
      ]
    }
  ]
}
No extra text, no markdown, just the JSON.`;

const ALLOWED_BUDGETS = ["Cheap", "Moderate", "Luxury"];
const ALLOWED_TRAVELERS = ["1 person", "2 people", "3-5 people", "5-10 people"];

function sanitizeText(str, maxLen = 100) {
  return String(str).replace(/[^a-zA-Z0-9\s,.-]/g, "").trim().slice(0, maxLen);
}

app.post("/api/generate-trip", async (req, res) => {
  const { location, days, budget, traveler } = req.body;
  if (!location || !days || !budget || !traveler)
    return res.status(400).json({ error: "Missing fields" });

  const safeLocation = sanitizeText(location, 100);
  const safeDays = Math.min(Math.max(parseInt(days) || 1, 1), 30);
  if (!ALLOWED_BUDGETS.includes(budget))
    return res.status(400).json({ error: "Invalid budget" });
  if (!ALLOWED_TRAVELERS.includes(traveler))
    return res.status(400).json({ error: "Invalid traveler option" });

  try {
    const model = genAI.getGenerativeModel({
      model: "gemini-3.5-flash-lite",
      generationConfig: { responseMimeType: "application/json", maxOutputTokens: 4096 },
    });

    const prompt = AI_PROMPT
      .replace("{location}", safeLocation)
      .replace(/{totalDays}/g, safeDays)
      .replace("{traveler}", traveler)
      .replace("{budget}", budget);

    const result = await model.generateContent(prompt);
    const text = result.response.text();
    const json = JSON.parse(text.replace(/```json|```/g, "").trim());
    res.json(json);
  } catch (e) {
    console.error("Gemini error:", e.message);
    res.status(500).json({ error: e.message });
  }
});

app.get("/api/health", (_, res) => res.json({ status: "ok" }));

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
