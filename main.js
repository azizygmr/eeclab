/* DC Motor Simulation - Main Logic 
   Includes: Physics Calculation, Chart.js Integration, Three.js 3D Model, 2D Circuit Drawing
*/

// --- Global Variables ---
let chartVaInstance = null;
let chartIfInstance = null;
let chartIaInstance = null;

// Three.js Globals
let scene, camera, renderer, motorShaft, motorHousing, controls;

// Simulation Data Storage
let simData = [];
let currentSimIndex = 0;

// --- Initialization ---
document.addEventListener('DOMContentLoaded', () => {
    // 1. Initialize 3D Scene
    init3D();

    // 2. Button Listener
    document.getElementById('calc-btn').addEventListener('click', () => {
        runSimulation();
    });

    // 3. Input Listeners (Optional: auto-recalculate on change, currently just bound)
    const inputIds = ['p-rated', 'vt-rated', 'ra', 'n-max', 'n-base'];
    inputIds.forEach(id => {
        document.getElementById(id).addEventListener('input', () => {
            // Uncomment next line if you want real-time calculation without pressing button
            // runSimulation(); 
        });
    });

    // 4. Slider Listener (The core interaction)
    document.getElementById('sim-slider').addEventListener('input', (e) => {
        const val = parseFloat(e.target.value);
        updateVisuals(val);
    });

    // 5. Initialize Charts with empty data
    initEmptyCharts();

    // 6. Start Animation Loop
    animate3D();
});

// --- 3D Scene Logic (Three.js) ---
function init3D() {
    const container = document.getElementById('3d-container');
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x1a1a1a); // Dark gray background

    // Camera Setup
    camera = new THREE.PerspectiveCamera(45, container.clientWidth / container.clientHeight, 0.1, 1000);
    camera.position.set(3, 3, 6); // Isometric-like view
    camera.lookAt(0, 0, 0);

    // Renderer Setup
    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(container.clientWidth, container.clientHeight);
    container.appendChild(renderer.domElement);

    // --- ORBIT CONTROLS ---
    // Allows user to rotate, zoom, and pan the motor
    if (typeof THREE.OrbitControls !== 'undefined') {
        controls = new THREE.OrbitControls(camera, renderer.domElement);
        controls.enableDamping = true;
        controls.dampingFactor = 0.05;
        controls.minDistance = 2;
        controls.maxDistance = 15;
    } else {
        console.warn("OrbitControls not loaded. Please ensure the script tag is present in HTML.");
    }

    // Lighting
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
    scene.add(ambientLight);
    const dirLight = new THREE.DirectionalLight(0xffffff, 1);
    dirLight.position.set(5, 5, 5);
    scene.add(dirLight);

    // 1. Motor Housing (Stator)
    const housingGeo = new THREE.CylinderGeometry(1.2, 1.2, 2.5, 32, 1, true);
    const housingMat = new THREE.MeshPhongMaterial({
        color: 0x444444,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.8
    });
    motorHousing = new THREE.Mesh(housingGeo, housingMat);
    motorHousing.rotation.z = Math.PI / 2;
    scene.add(motorHousing);

    // 2. Coils (Visual representation)
    const copperMaterial = new THREE.MeshPhongMaterial({ color: 0xb87333 });
    const coilGeo = new THREE.TorusGeometry(1.25, 0.1, 16, 100);
    const coil1 = new THREE.Mesh(coilGeo, copperMaterial);
    const coil2 = new THREE.Mesh(coilGeo, copperMaterial);
    coil1.position.x = -0.8;
    coil2.position.x = 0.8;
    coil1.rotation.y = Math.PI / 2;
    coil2.rotation.y = Math.PI / 2;
    scene.add(coil1);
    scene.add(coil2);

    // 3. Shaft (Rotor)
    const shaftGeo = new THREE.CylinderGeometry(0.4, 0.4, 4, 32);
    const shaftMat = new THREE.MeshPhongMaterial({ color: 0xcccccc });
    motorShaft = new THREE.Mesh(shaftGeo, shaftMat);
    motorShaft.rotation.z = Math.PI / 2;

    // Red stripe on shaft to visualize rotation
    const stripeGeo = new THREE.BoxGeometry(0.9, 3, 0.05);
    const stripeMat = new THREE.MeshBasicMaterial({ color: 0xff0000 });
    const stripe = new THREE.Mesh(stripeGeo, stripeMat);
    motorShaft.add(stripe);

    scene.add(motorShaft);

    // Handle Window Resize
    window.addEventListener('resize', () => {
        if (!container) return;
        const width = container.clientWidth;
        const height = container.clientHeight;
        renderer.setSize(width, height);
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
    });
}

function animate3D() {
    requestAnimationFrame(animate3D);

    // Update controls (required for damping)
    if (controls) controls.update();

    // Rotate Motor based on slider value
    const sliderVal = parseFloat(document.getElementById('sim-slider').value);
    if (motorShaft) {
        // Simple rotation logic: Speed proportional to RPM
        // Dividing by 60 for consistency, multiplier for visual effect
        motorShaft.rotation.x += (sliderVal / 60) * 0.15;
    }

    renderer.render(scene, camera);

    // Trigger 2D redraw every frame for animations
    draw2DCircuit();
}

// --- Chart.js Setup ---
function initEmptyCharts() {
    const emptyLabels = [0, 500, 1000, 1500, 2000, 2400];
    const emptyData = [null, null, null, null, null, null];
    // Initialize with a default base speed marker
    updateCharts(emptyLabels, emptyData, emptyData, emptyData, 1450);
}

function updateCharts(labels, vaData, ifData, iaData, n_base) {
    const commonOptions = (yLabel) => ({
        responsive: true,
        maintainAspectRatio: false,
        animation: false, // Disable animation for performance during updates
        interaction: { mode: 'index', intersect: false },
        plugins: { legend: { display: true } },
        scales: {
            x: {
                title: { display: true, text: 'Speed (rpm)' },
                grid: {
                    // Highlight Base Speed
                    color: (ctx) => ctx.tick.value === n_base ? 'rgba(255, 0, 0, 0.5)' : 'rgba(0, 0, 0, 0.1)',
                    lineWidth: (ctx) => ctx.tick.value === n_base ? 2 : 1
                }
            },
            y: {
                title: { display: true, text: yLabel },
                beginAtZero: true
            }
        }
    });

    const createChart = (canvasId, instance, label, data, color, yLabel) => {
        const ctx = document.getElementById(canvasId).getContext('2d');
        if (instance) instance.destroy();

        return new Chart(ctx, {
            type: 'line',
            data: {
                labels: labels,
                datasets: [{
                    label: label,
                    data: data,
                    borderColor: color,
                    backgroundColor: color,
                    borderWidth: 2,
                    pointRadius: 0,
                    pointHoverRadius: 5,
                    tension: 0.3
                }]
            },
            options: commonOptions(yLabel)
        });
    };

    chartVaInstance = createChart('chartVa', chartVaInstance, 'Armature Voltage (Va)', vaData, '#2563eb', 'Volt (V)');
    chartIfInstance = createChart('chartIf', chartIfInstance, 'Field Current (If)', ifData, '#16a34a', 'Amper (A)');
    chartIaInstance = createChart('chartIa', chartIaInstance, 'Armature Current (Ia)', iaData, '#dc2626', 'Amper (A)');
}

// --- Physics Calculation Engine ---
function runSimulation() {
    // 1. Get Values
    const P_rated = parseFloat(document.getElementById('p-rated').value);
    const Vt_rated = parseFloat(document.getElementById('vt-rated').value);
    const Ra = parseFloat(document.getElementById('ra').value);
    const n_max = parseFloat(document.getElementById('n-max').value);
    const n_base = parseFloat(document.getElementById('n-base').value);
    const errorDiv = document.getElementById('error-message');

    // 2. Reset Error
    errorDiv.style.display = 'none';
    errorDiv.innerText = '';

    // 3. Validation
    if (isNaN(P_rated) || isNaN(Vt_rated) || isNaN(Ra) || isNaN(n_max) || isNaN(n_base)) return;

    // 4. Constants Calculation
    // We assume the motor hits rated voltage at 2400rpm with If=4.5A (Reference Point)
    const If_ref = 4.5;
    const n_ref_point = 2400;
    const rpmToRad = (n) => n * (Math.PI / 30);

    const w_ref_point = rpmToRad(n_ref_point);
    const w_base = rpmToRad(n_base);

    // Motor Constant (Kf)
    const Kf = 250 / (If_ref * w_ref_point);

    // Load Torque (Assumed constant power load at max speed projected as torque)
    const w_max = rpmToRad(n_max);
    const T_load = P_rated / w_max;

    // 5. Base Speed Validity Check
    // Calculate required power at base speed
    const P_at_base = T_load * w_base;
    // Check discriminant for quadratic equation
    const delta_base = Math.pow(Vt_rated, 2) - 4 * Ra * P_at_base;

    if (delta_base < 0) {
        showError("ERROR: Motor cannot operate at Base Speed with given parameters (Voltage insufficient).");
        return;
    }

    // Calculate Base Values
    const Ia_base = (Vt_rated - Math.sqrt(delta_base)) / (2 * Ra);
    const Ea_base = Vt_rated - (Ia_base * Ra);
    const If_max = Ea_base / (Kf * w_base); // Maximum flux current

    // 6. Simulation Loop
    const n_data = [];
    const Va_data = [];
    const If_data = [];
    const Ia_data = [];
    simData = []; // Clear old sim data

    const step = 20; // Resolution

    for (let n = 0; n <= n_max; n += step) {
        const w = rpmToRad(n);
        let Va, If, Ia;

        if (n === 0) {
            // Start condition
            Va = 0; If = If_max; Ia = Ia_base;
        } else if (n <= n_base) {
            // --- CONSTANT FLUX REGION (Armature Control) ---
            If = If_max;
            Ia = T_load / (Kf * If);
            const Ea = Kf * If * w;
            Va = Ea + (Ia * Ra);
        } else {
            // --- FIELD WEAKENING REGION ---
            Va = Vt_rated;
            const P_current = T_load * w;
            const delta = Math.pow(Vt_rated, 2) - 4 * Ra * P_current;

            if (delta < 0) {
                // Physical limit reached
                Ia = 0; If = 0;
            } else {
                Ia = (Vt_rated - Math.sqrt(delta)) / (2 * Ra);
                const Ea = Vt_rated - (Ia * Ra);
                If = Ea / (Kf * w);
            }
        }

        // Store Data
        n_data.push(n);
        Va_data.push(Va);
        If_data.push(If);
        Ia_data.push(Ia);
        simData.push({ n, Va, If, Ia });
    }

    // 7. Update UI
    updateCharts(n_data, Va_data, If_data, Ia_data, n_base);

    // Setup Slider
    const slider = document.getElementById('sim-slider');
    slider.min = 0;
    slider.max = n_max;
    slider.step = step;
    slider.value = 0; // Reset to 0

    updateVisuals(0); // Show initial state
}

// --- Visual Updates (Syncs everything) ---
function updateVisuals(rpm) {
    if (simData.length === 0) return;

    // Find closest data point
    let data = simData.find(d => Math.abs(d.n - rpm) < 10);

    if (!data) {
        data = simData[0];
    }

    // Update Text Panels
    document.getElementById('disp-n').innerText = data.n.toFixed(0);
    document.getElementById('disp-va').innerText = data.Va ? data.Va.toFixed(1) : '0';
    document.getElementById('disp-ia').innerText = data.Ia ? data.Ia.toFixed(2) : '0';
    document.getElementById('disp-if').innerText = data.If ? data.If.toFixed(2) : '0';
}

function showError(msg) {
    const errorDiv = document.getElementById('error-message');
    errorDiv.innerText = msg;
    errorDiv.style.display = 'block';
}

// --- 2D Canvas Circuit Drawing ---
function draw2DCircuit() {
    const canvas = document.getElementById('circuitCanvas');
    if (!canvas.parentElement) return;

    const ctx = canvas.getContext('2d');
    const width = canvas.width = canvas.parentElement.clientWidth;
    const height = canvas.height = canvas.parentElement.clientHeight;

    // Get current simulation values from the DOM
    const currentRPM = parseFloat(document.getElementById('disp-n').innerText) || 0;
    const currentVa = parseFloat(document.getElementById('disp-va').innerText) || 0;
    const currentIa = parseFloat(document.getElementById('disp-ia').innerText) || 0;

    // Clear Screen
    ctx.clearRect(0, 0, width, height);

    ctx.strokeStyle = '#333';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const margin = 40;
    const midY = height / 2;

    // 1. Draw Voltage Source
    ctx.beginPath();
    ctx.moveTo(margin, midY - 60);
    ctx.lineTo(margin, midY + 60);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(margin, midY - 60, 5, 0, Math.PI * 2);
    ctx.stroke();

    // Voltage Label
    ctx.font = 'bold 16px Arial';
    ctx.fillStyle = '#000';
    ctx.fillText(`Va: ${currentVa.toFixed(1)}V`, margin - 10, midY - 75);

    // 2. Draw Wires (Circuit Path)
    ctx.beginPath();
    // Top wire
    ctx.moveTo(margin, midY - 60);
    ctx.lineTo(margin + 60, midY - 60); // To Resistor
    ctx.moveTo(margin + 100, midY - 60); // From Resistor
    ctx.lineTo(width - margin - 60, midY - 60); // To Motor

    // Right wire (Motor side)
    ctx.moveTo(width - margin, midY - 60);
    ctx.lineTo(width - margin, midY + 60);
    ctx.lineTo(width - margin - 60, midY + 60);

    // Bottom wire (Return path)
    ctx.moveTo(margin + 40, midY + 60);
    ctx.lineTo(margin, midY + 60);
    ctx.stroke();

    // 3. Draw Resistor (Ra) - Zigzag
    ctx.beginPath();
    ctx.moveTo(margin + 60, midY - 60);
    ctx.lineTo(margin + 70, midY - 70);
    ctx.lineTo(margin + 80, midY - 50);
    ctx.lineTo(margin + 90, midY - 70);
    ctx.lineTo(margin + 100, midY - 60);
    ctx.stroke();
    ctx.fillText(`Ra`, margin + 65, midY - 80);

    // 4. Draw Motor Symbol
    const motorX = width - margin - 60;
    const motorY = midY;
    const motorRadius = 40;

    ctx.beginPath();
    ctx.arc(motorX, motorY, motorRadius, 0, Math.PI * 2);
    ctx.fillStyle = '#f0f0f0';
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#333';
    ctx.fillText('M', motorX - 7, motorY + 5);

    // Motor Brushes
    ctx.beginPath();
    ctx.moveTo(motorX, motorY - motorRadius);
    ctx.lineTo(motorX, motorY - 60);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(motorX, motorY + motorRadius);
    ctx.lineTo(motorX, motorY + 60);
    ctx.stroke();

    // 5. 2D Motor Rotation Animation (Spinning Cross)
    if (currentRPM > 0) {
        ctx.save();
        ctx.translate(motorX, motorY);
        // Rotate based on time and speed
        const rotation = (Date.now() / 1000) * (currentRPM / 60) * Math.PI;
        ctx.rotate(rotation);
        ctx.strokeStyle = 'rgba(255,0,0,0.5)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-30, 0);
        ctx.lineTo(30, 0);
        ctx.moveTo(0, -30);
        ctx.lineTo(0, 30);
        ctx.stroke();
        ctx.restore();
    }

    // 6. Current Flow Animation (Moving Red Dots)
    if (currentIa > 0) {
        const time = Date.now() / 1000;
        const speed = currentIa * 1.5; // Visual speed multiplier
        const offset = (time * speed) % 30;

        ctx.fillStyle = '#dc2626'; // Red
        // Loop through wire path
        for (let i = margin; i < width - margin; i += 30) {
            // Skip areas occupied by Resistor and Motor
            if (i > margin + 60 && i < margin + 100) continue;
            if (i > motorX - 40 && i < motorX + 40) continue;

            let x = i + offset;
            if (x > width - margin) x -= (width - 2 * margin);

            ctx.beginPath();
            ctx.arc(x, midY - 60, 4, 0, Math.PI * 2); // Top wire
            ctx.fill();
        }


        ctx.font = 'bold 14px Arial';
        ctx.fillStyle = '#dc2626';
        ctx.fillText(`${currentIa.toFixed(2)}A`, width / 2 - 20, midY - 35);
    }
}