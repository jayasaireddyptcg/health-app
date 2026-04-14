"""Prāna Health — Seed demo data. Run: python seed.py"""
import asyncio
from datetime import datetime, timedelta, date
from db import init_db, async_session, User, Lab, Subscription, Order, Report, Biomarker, Insight, Role, Plan, SubStatus, OrderStatus, DrawType, BmStatus, Severity
from services import hash_pw

LABS = [
    {"name": "Thyrocare Diagnostics", "license_no": "NABL-MC-4521", "address": "Plot 15, TTC MIDC, Turbhe", "city": "Mumbai", "pincode": "400705", "service_pincodes": ["400001","400002","400050","400051","400068","400705"], "lat": 19.0728, "lng": 72.9984, "home_collection": True, "home_fee": 199, "rating": 4.5, "total_orders": 1247, "phone": "+912227645678", "email": "orders@thyrocare.com"},
    {"name": "SRL Diagnostics", "license_no": "NABL-MC-3298", "address": "Prime Square, Kharghar", "city": "Mumbai", "pincode": "410210", "service_pincodes": ["400001","400003","400010","410210"], "lat": 19.0330, "lng": 73.0650, "home_collection": True, "home_fee": 249, "rating": 4.3, "total_orders": 892, "phone": "+912240405050", "email": "info@srl.com"},
    {"name": "Dr. Lal PathLabs", "license_no": "NABL-MC-1156", "address": "Palm Beach Road, Vashi", "city": "Mumbai", "pincode": "400703", "service_pincodes": ["400601","400703","400706"], "lat": 19.0770, "lng": 72.9981, "home_collection": False, "rating": 4.6, "total_orders": 2103, "phone": "+912233556677", "email": "navi@lalpath.com"},
    {"name": "Metropolis Healthcare", "license_no": "NABL-MC-2087", "address": "New Link Road, Andheri W", "city": "Mumbai", "pincode": "400053", "service_pincodes": ["400053","400058","400061"], "lat": 19.1364, "lng": 72.8296, "home_collection": True, "home_fee": 199, "rating": 4.4, "total_orders": 1534, "phone": "+912240436000", "email": "andheri@metropolis.com"},
    {"name": "Neuberg Diagnostics", "license_no": "NABL-BLR-0891", "address": "80 Feet Road, Koramangala", "city": "Bangalore", "pincode": "560034", "service_pincodes": ["560034","560095","560047"], "lat": 12.9352, "lng": 77.6245, "home_collection": True, "home_fee": 149, "rating": 4.2, "total_orders": 678},
    {"name": "Vijaya Diagnostic", "license_no": "NABL-HYD-1432", "address": "Raj Bhavan Rd, Somajiguda", "city": "Hyderabad", "pincode": "500082", "service_pincodes": ["500082","500034","500003"], "lat": 17.4239, "lng": 78.4509, "home_collection": True, "home_fee": 149, "rating": 4.7, "total_orders": 1891},
    {"name": "Apollo Diagnostics", "license_no": "NABL-DEL-2201", "address": "Defence Colony, South Delhi", "city": "Delhi NCR", "pincode": "110024", "service_pincodes": ["110024","110003","110001","110048"], "lat": 28.5721, "lng": 77.2329, "home_collection": True, "home_fee": 199, "rating": 4.5, "total_orders": 2456},
]

BMS = [
    ("Hemoglobin", 13.2, "g/dL", 12, 17.5, "Blood", "optimal"),
    ("Vitamin D", 18, "ng/mL", 30, 100, "Nutrients", "low"),
    ("HbA1c", 5.9, "%", 4, 5.6, "Metabolic", "elevated"),
    ("Fasting Glucose", 108, "mg/dL", 70, 100, "Metabolic", "elevated"),
    ("Total Cholesterol", 195, "mg/dL", 0, 200, "Heart", "optimal"),
    ("LDL", 130, "mg/dL", 0, 100, "Heart", "elevated"),
    ("HDL", 52, "mg/dL", 40, 60, "Heart", "optimal"),
    ("Triglycerides", 160, "mg/dL", 0, 150, "Heart", "elevated"),
    ("Creatinine", 0.9, "mg/dL", 0.7, 1.3, "Kidney", "optimal"),
    ("Ferritin", 28, "ng/mL", 30, 400, "Nutrients", "low"),
    ("B12", 320, "pg/mL", 200, 900, "Nutrients", "optimal"),
    ("hs-CRP", 4.2, "mg/L", 0, 1.0, "Inflammation", "high"),
    ("Insulin", 14.5, "µIU/mL", 2.6, 11.1, "Metabolic", "elevated"),
    ("TSH", 3.8, "mIU/L", 0.4, 4.0, "Thyroid", "borderline"),
    ("Cortisol", 22, "µg/dL", 6, 18, "Hormones", "elevated"),
    ("SGPT (ALT)", 35, "U/L", 7, 56, "Liver", "optimal"),
    ("SGOT (AST)", 28, "U/L", 10, 40, "Liver", "optimal"),
    ("Uric Acid", 7.2, "mg/dL", 3.4, 7, "Kidney", "elevated"),
    ("Free T4", 1.1, "ng/dL", 0.8, 1.8, "Thyroid", "optimal"),
    ("Testosterone", 420, "ng/dL", 300, 1000, "Hormones", "optimal"),
]

INSIGHTS = [
    ("Pre-Diabetic Pattern", "high", "⚠️", "Fasting glucose 108, HbA1c 5.9%, insulin 14.5 — insulin resistance. Extremely common in South Asians.", ["Replace white rice with millets (ragi, jowar, bajra)", "Walk 20min immediately after every meal", "14:10 intermittent fasting", "Retest HbA1c + insulin in 8 weeks", "1 tsp cinnamon daily"], ["HbA1c","Fasting Glucose","Insulin","Triglycerides"], "metabolic", 0.95),
    ("Severe Vitamin D Deficiency", "high", "☀️", "Vitamin D at 18 ng/mL — critically low (optimal 40-60). 77% of Indians are deficient. Weakens bones, immunity, causes fatigue.", ["D3 sachets 60K IU/week × 8 weeks (Calcirol/D-Rise)", "Maintenance 2K IU daily", "15-20 min morning sunlight before 10 AM", "Take with fat-containing meal", "Add K2 (MK-7) 100mcg daily"], ["Vitamin D"], "nutrition", 0.98),
    ("Systemic Inflammation", "high", "🔥", "hs-CRP at 4.2 — 4× above optimal. Drives heart disease, aging, metabolic dysfunction.", ["Omega-3 fish oil 2g EPA+DHA daily", "Cut seed oils → cold-pressed mustard oil or ghee", "Turmeric + black pepper daily or curcumin 500mg", "30-day sugar and processed food reset", "Get dental checkup"], ["hs-CRP"], "inflammation", 0.92),
    ("Cardiovascular Risk", "medium", "❤️", "LDL 130 + triglycerides 160 — concerning for South Asians who have 2× global heart disease risk.", ["Daily almonds + walnuts", "Soluble fiber: oats, rajma, chana dal", "150 min/week exercise", "Get ApoB + Lp(a) tested"], ["LDL","Triglycerides","HDL"], "cardiovascular", 0.88),
    ("Iron Depletion", "medium", "🩸", "Ferritin 28 — pre-anemic zone. Expect fatigue, hair loss, poor focus.", ["Iron bisglycinate 25mg daily", "Pair with Vitamin C (amla, lemon)", "No chai/coffee within 1hr of iron meals", "Beetroot, pomegranate, jaggery, dates"], ["Ferritin","Hemoglobin"], "nutrition", 0.90),
    ("Chronic Stress", "low", "😰", "Cortisol 22 µg/dL — persistent stress response. Promotes belly fat, disrupts sleep, raises blood sugar.", ["Pranayama 10min daily (box breathing 4-4-4-4)", "Ashwagandha KSM-66 600mg daily", "Screens off by 10 PM", "20min nature walk daily", "Magnesium glycinate 200mg before bed"], ["Cortisol"], "hormonal", 0.85),
]

async def seed():
    await init_db()
    async with async_session() as db:
        # Patient
        patient = User(email="demo@pranahealth.in", password_hash=hash_pw("demo1234"), name="Aarav Mehta", phone="+919876543210", role=Role.PATIENT, city="Mumbai", pincode="400001", dob=date(1994,5,15), gender="Male", lat=19.076, lng=72.877)
        db.add(patient); await db.flush()
        print(f"✓ Patient: demo@pranahealth.in / demo1234")

        sub = Subscription(user_id=patient.id, plan=Plan.ANNUAL, status=SubStatus.ACTIVE, amount=1999, starts_at=datetime.utcnow()-timedelta(days=30), expires_at=datetime.utcnow()+timedelta(days=335), draws_total=1, draws_used=1)
        db.add(sub); await db.flush()

        # Labs
        lab_entities = []
        for i, ld in enumerate(LABS):
            lu = User(email=f"lab{i+1}@pranahealth.in", password_hash=hash_pw("lab12345"), name=f"{ld['name']} Admin", role=Role.LAB, city=ld["city"])
            db.add(lu); await db.flush()
            lab_row = {**ld, "booking_lab_fee_inr": float(600 + i * 50)}
            lab = Lab(user_id=lu.id, is_verified=True, **lab_row)
            db.add(lab); await db.flush()
            lab_entities.append(lab)
            print(f"✓ Lab: {lab.name} ({lab.city})")
        print(f"  Lab login: lab1@pranahealth.in / lab12345")

        # Completed order + report
        order = Order(
            order_no="PH-00001",
            patient_id=patient.id,
            lab_id=lab_entities[0].id,
            sub_id=sub.id,
            status=OrderStatus.COMPLETED,
            draw_type=DrawType.LAB_VISIT,
            preferred_date=date(2026, 3, 18),
            preferred_time="8:00-9:00 AM",
            city="Mumbai",
            platform_fee_inr=199.0,
            lab_fee_inr=600.0,
            payment_status="paid",
            collected_at=datetime(2026, 3, 18, 8, 45),
            completed_at=datetime(2026, 3, 20, 14, 5),
        )
        db.add(order); await db.flush()

        report = Report(order_id=order.id, patient_id=patient.id, ai_status="done", prana_score=72, bio_age=29, grade="B+", ai_model="gemini-2.0-flash",
            health_plan={"diet":["Millets over rice","2 servings dal daily","Daily almonds + walnuts","Turmeric + black pepper in every meal","Cut sugar → jaggery/dates","Seasonal fruits: guava, amla, papaya"],
                "supplements":["Vit D3 60K IU/wk × 8 wks → 2K daily","Iron bisglycinate 25mg + Vitamin C","Omega-3 2g EPA+DHA","Curcumin 500mg with piperine","Magnesium glycinate 200mg","Ashwagandha KSM-66 600mg"],
                "lifestyle":["30min walk after every meal","150 min/wk exercise","Morning sunlight 15-20min","Sleep 7-8hrs, screens off 10 PM","Pranayama 10min daily","No chai 1hr before/after iron meals","3L water daily"],
                "followup":["HbA1c + insulin in 8 weeks","Vitamin D after 12 weeks","hs-CRP in 3 months","ApoB + Lp(a) cardiac panel","Ferritin recheck (target >50)"]})
        db.add(report); await db.flush()

        for n, v, u, rmin, rmax, cat, st in BMS:
            db.add(Biomarker(report_id=report.id, name=n, value=v, unit=u, ref_min=rmin, ref_max=rmax, category=cat, status=BmStatus(st)))
        for i, (t, sev, icon, summ, acts, rel, cat, conf) in enumerate(INSIGHTS):
            db.add(Insight(report_id=report.id, title=t, severity=Severity(sev), icon=icon, summary=summ, actions=acts, related_biomarkers=rel, category=cat, confidence=conf, sort_order=i))

        # Extra orders for lab dashboard
        for i, (name, st) in enumerate([("Priya Sharma", OrderStatus.PENDING), ("Vikram Reddy", OrderStatus.SCHEDULED), ("Neha Gupta", OrderStatus.SAMPLE_COLLECTED)]):
            p = User(email=f"p{i+2}@pranahealth.in", password_hash=hash_pw("pass1234"), name=name, role=Role.PATIENT, city="Mumbai")
            db.add(p); await db.flush()
            ps = Subscription(user_id=p.id, plan=Plan.ANNUAL, status=SubStatus.ACTIVE, amount=1999, starts_at=datetime.utcnow(), expires_at=datetime.utcnow()+timedelta(days=365), draws_total=1, draws_used=1)
            db.add(ps); await db.flush()
            db.add(
                Order(
                    order_no=f"PH-{10000 + i + 2:05d}",
                    patient_id=p.id,
                    lab_id=lab_entities[0].id,
                    sub_id=ps.id,
                    status=st,
                    preferred_date=date(2026, 3, 20 + i),
                    preferred_time="8:00-9:00 AM",
                    city="Mumbai",
                    platform_fee_inr=199.0,
                    lab_fee_inr=650.0,
                    payment_status="paid",
                )
            )

        # Admin
        db.add(User(email="admin@pranahealth.in", password_hash=hash_pw("admin1234"), name="Admin", role=Role.ADMIN))

        await db.commit()
        print(f"\n✅ Seeded! Admin: admin@pranahealth.in / admin1234")

if __name__ == "__main__":
    asyncio.run(seed())
