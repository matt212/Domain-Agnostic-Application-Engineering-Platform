
// const fs = require("fs");
// const path = require("path");
// const { execFileSync } = require("child_process");
// const { randomUUID } = require("crypto");

// const RUN_ID = `RUN_${Date.now()}_${randomUUID().slice(0, 6)}`;

// const BASE_DIR = __dirname;

// const INPUT_DIR = path.join(BASE_DIR, "input");
// //const OUTPUT_DIR = path.join(BASE_DIR, "output");
// const OUTPUT_DIR = path.join(BASE_DIR, "aiOutput");

// const REGISTRY_FILE = path.join(
//     BASE_DIR,
//     "masterRegistry.json"
// );

// const STAGE1 = path.join(INPUT_DIR, "dummyStage1.js");
// const STAGE2 = path.join(INPUT_DIR, "dummyStage2.js");

// fs.mkdirSync(OUTPUT_DIR, { recursive: true });

// console.log("\n================================");
// console.log("ORCHESTRATION TEST");
// console.log("RUN ID:", RUN_ID);
// console.log("================================");

// // -------------------------------------
// // MASTER JSON
// // -------------------------------------

// function loadRegistry() {
//     if (!fs.existsSync(REGISTRY_FILE)) {
//         return { runs: {} };
//     }

//     return JSON.parse(
//         fs.readFileSync(REGISTRY_FILE, "utf8")
//     );
// }

// function saveRegistry(registry) {
//     fs.writeFileSync(
//         REGISTRY_FILE,
//         JSON.stringify(registry, null, 2)
//     );
// }

// // -------------------------------------
// // GET FILES BEFORE EXECUTION
// // -------------------------------------

// function getFiles() {
//     return new Set(
//         fs.readdirSync(OUTPUT_DIR)
//     );
// }

// // -------------------------------------
// // EXECUTE NODE SCRIPT
// // -------------------------------------

// function executeStage(scriptPath, inputFiles = []) {

//     const before = getFiles();

//     console.log("\nEXECUTING:", scriptPath);

//     execFileSync(
//         process.execPath,
//         [scriptPath, ...inputFiles],
//         {
//             stdio: "inherit"
//         }
//     );

//     const after = getFiles();

//     const newFiles = [...after].filter(
//         file => !before.has(file)
//     );

//     if (newFiles.length !== 1) {
//         throw new Error(
//             `Expected exactly one new output file. Found: ${newFiles.length}`
//         );
//     }

//     const outputPath = path.join(
//         OUTPUT_DIR,
//         newFiles[0]
//     );

//     console.log("\nOUTPUT DETECTED:", newFiles[0]);

//     return {
//         filename: newFiles[0],
//         path: outputPath
//     };
// }

// // -------------------------------------
// // REGISTER OUTPUT IN MASTER JSON
// // -------------------------------------

// function registerOutput(stageId, output) {

//     const registry = loadRegistry();

//     registry.runs[RUN_ID].stages[stageId] = {
//         status: "COMPLETED",
//         filename: output.filename,
//         path: path.relative(BASE_DIR, output.path)
//     };

//     saveRegistry(registry);

//     console.log("REGISTERED IN MASTER JSON:", stageId);
// }

// // -------------------------------------
// // RETRIEVE OUTPUT FROM MASTER JSON
// // -------------------------------------

// function getRegisteredOutput(stageId) {

//     const registry = loadRegistry();

//     const stage = registry.runs[RUN_ID].stages[stageId];

//     if (!stage) {
//         throw new Error(`Stage not registered: ${stageId}`);
//     }

//     const outputPath = path.resolve(
//         BASE_DIR,
//         stage.path
//     );

//     console.log(
//         "\nREADING INPUT PATH FROM MASTER JSON:",
//         outputPath
//     );

//     return outputPath;
// }

// // -------------------------------------
// // MAIN
// // -------------------------------------

// function main() {

//     const registry = loadRegistry();

//     registry.runs[RUN_ID] = {
//         runId: RUN_ID,
//         status: "IN_PROGRESS",
//         stages: {}
//     };

//     saveRegistry(registry);

//     try {

//         // STAGE 1
//         console.log("\n========== STAGE 1 ==========");

//         const output1 = executeStage(STAGE1);
//         console.log("\n========== STAGE 1222 ==========");

// console.log(output1);
//         registerOutput("STAGE_1", output1);

//         // STAGE 2
//         console.log("\n========== STAGE 2 ==========");

//         // Retrieve exact output from master JSON.
//         const stage1Input = getRegisteredOutput("STAGE_1");

//         // Pass that path to the second Node process.
//         const output2 = executeStage(
//             STAGE2,
//             [stage1Input]
//         );

//         registerOutput("STAGE_2", output2);

//         // COMPLETE
//         const finalRegistry = loadRegistry();

//         finalRegistry.runs[RUN_ID].status = "COMPLETED";

//         saveRegistry(finalRegistry);

//         console.log("\n================================");
//         console.log("ORCHESTRATION TEST SUCCESSFUL");
//         console.log("RUN ID:", RUN_ID);
//         console.log("================================");

//     } catch (error) {

//         const failedRegistry = loadRegistry();

//         failedRegistry.runs[RUN_ID].status = "FAILED";
//         failedRegistry.runs[RUN_ID].error = error.message;

//         saveRegistry(failedRegistry);

//         console.error("\nFAILED:", error.message);

//         process.exitCode = 1;
//     }
// }

// main();

const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const { randomUUID } = require("crypto");

// ============================================================
// CONFIGURATION
// ============================================================

const BASE_DIR = __dirname;

const INPUT_DIR = path.join(BASE_DIR, "input");
const OUTPUT_DIR = path.join(BASE_DIR, "aiOutput");

const REGISTRY_FILE = path.join(
    BASE_DIR,
    "masterRegistry.json"
);

const RUN_ID =
    `RUN_${Date.now()}_${randomUUID().slice(0, 6)}`;

fs.mkdirSync(OUTPUT_DIR, { recursive: true });

// ============================================================
// STAGE CONFIGURATION
//
// inputStages:
//   "ALL_PREVIOUS" = pass every preceding stage output.
//
//   []              = no input files.
//
//   ["STAGE_1"]     = pass only the specified stage output.
//
// Scripts receive input file paths as positional arguments.
// ============================================================

const STAGES = [
    {
        id: "STAGE_1",
        script: "dummyStage1.js",
        inputStages: []
    },
    {
        id: "STAGE_2",
        script: "dummyStage2.js",
        inputStages: "ALL_PREVIOUS"
    },
    {
        id: "STAGE_3",
        script: "dummyStage3.js",
        inputStages: "ALL_PREVIOUS"
    },
    // {
    //     id: "STAGE_4",
    //     script: "dummyStage4.js",
    //     inputStages: "ALL_PREVIOUS"
    // },
    // {
    //     id: "STAGE_5",
    //     script: "dummyStage5.js",
    //     inputStages: "ALL_PREVIOUS"
    // },
    // {
    //     id: "STAGE_6",
    //     script: "dummyStage6.js",
    //     inputStages: "ALL_PREVIOUS"
    // },
    // {
    //     id: "STAGE_7",
    //     script: "dummyStage7.js",
    //     inputStages: "ALL_PREVIOUS"
    // },
    // {
    //     id: "STAGE_8",
    //     script: "dummyStage8.js",
    //     inputStages: "ALL_PREVIOUS"
    // },
    // {
    //     id: "STAGE_9",
    //     script: "dummyStage9.js",
    //     inputStages: "ALL_PREVIOUS"
    // },
    // {
    //     id: "STAGE_10",
    //     script: "dummyStage10.js",
    //     inputStages: "ALL_PREVIOUS"
    // },
    // {
    //     id: "STAGE_11",
    //     script: "dummyStage11.js",
    //     inputStages: "ALL_PREVIOUS"
    // },
    // {
    //     id: "STAGE_12",
    //     script: "dummyStage12.js",
    //     inputStages: "ALL_PREVIOUS"
    // }
];

// ============================================================
// MASTER JSON
// ============================================================

function loadRegistry() {

    if (!fs.existsSync(REGISTRY_FILE)) {
        return { runs: {} };
    }

    return JSON.parse(
        fs.readFileSync(REGISTRY_FILE, "utf8")
    );
}

function saveRegistry(registry) {

    const tempFile = `${REGISTRY_FILE}.tmp`;

    fs.writeFileSync(
        tempFile,
        JSON.stringify(registry, null, 2)
    );

    fs.renameSync(tempFile, REGISTRY_FILE);
}

// ============================================================
// FILESYSTEM SNAPSHOT
//
// Detects newly created OR modified output files.
// This is more reliable than checking only new filenames.
// ============================================================

function getOutputSnapshot() {

    const snapshot = {};

    for (const filename of fs.readdirSync(OUTPUT_DIR)) {

        const fullPath = path.join(OUTPUT_DIR, filename);

        if (!fs.statSync(fullPath).isFile()) {
            continue;
        }

        const stats = fs.statSync(fullPath);

        snapshot[filename] = {
            size: stats.size,
            mtimeMs: stats.mtimeMs
        };
    }

    return snapshot;
}

// ============================================================
// DETECT STAGE OUTPUT
// ============================================================

function detectStageOutput(beforeSnapshot) {

    const afterSnapshot = getOutputSnapshot();

    const changedFiles = Object.keys(afterSnapshot).filter(
        filename => {

            const before = beforeSnapshot[filename];
            const after = afterSnapshot[filename];

            return (
                !before ||
                before.size !== after.size ||
                before.mtimeMs !== after.mtimeMs
            );
        }
    );

    if (changedFiles.length !== 1) {

        throw new Error(
            `Expected exactly one new or modified output file. Found ${changedFiles.length}: ${changedFiles.join(", ")}`
        );
    }

    const filename = changedFiles[0];

    return {
        filename,
        path: path.join(OUTPUT_DIR, filename)
    };
}

// ============================================================
// EXECUTE STAGE
// ============================================================

function executeStage(stage, inputFiles) {

    const scriptPath = path.join(
        INPUT_DIR,
        stage.script
    );

    if (!fs.existsSync(scriptPath)) {
        throw new Error(
            `Stage script not found: ${scriptPath}`
        );
    }

    console.log("\n========================================");
    console.log(`EXECUTING ${stage.id}`);
    console.log("SCRIPT:", stage.script);
    console.log("INPUT FILE COUNT:", inputFiles.length);
    console.log("========================================");

    inputFiles.forEach((file, index) => {

        console.log(
            `INPUT ${index + 1}: ${file}`
        );
    });

    // Snapshot before executing the Node process.
    const beforeSnapshot = getOutputSnapshot();

    // Execute the existing script as a separate Node process.
    execFileSync(
        process.execPath,
        [
            scriptPath,
            ...inputFiles
        ],
        {
            cwd: BASE_DIR,
            stdio: "inherit",
            encoding: "utf8"
        }
    );

    // Discover actual output generated by this execution.
    const output = detectStageOutput(beforeSnapshot);

    console.log("\nOUTPUT DETECTED:");
    console.log(output.filename);

    return output;
}

// ============================================================
// REGISTER OUTPUT
// ============================================================

function registerOutput(stage, output) {

    const registry = loadRegistry();

    registry.runs[RUN_ID].stages[stage.id] = {

        status: "COMPLETED",

        output: {
            filename: output.filename,

            path: path.relative(
                BASE_DIR,
                output.path
            )
        },

        completedAt: new Date().toISOString()
    };

    saveRegistry(registry);

    console.log(
        `\nREGISTERED OUTPUT: ${stage.id}`
    );
}

// ============================================================
// RETRIEVE OUTPUT FROM MASTER JSON
// ============================================================

function getRegisteredOutput(stageId) {

    const registry = loadRegistry();

    const stage =
        registry.runs[RUN_ID]?.stages?.[stageId];

    if (!stage || stage.status !== "COMPLETED") {

        throw new Error(
            `Output not registered or stage incomplete: ${stageId}`
        );
    }

    const outputPath = path.resolve(
        BASE_DIR,
        stage.output.path
    );

    if (!fs.existsSync(outputPath)) {

        throw new Error(
            `Registered output file does not exist: ${outputPath}`
        );
    }

    console.log(
        `RETRIEVED FROM MASTER JSON: ${stageId} -> ${stage.output.filename}`
    );

    return outputPath;
}

// ============================================================
// RESOLVE INPUTS DYNAMICALLY
//
// Stage 1:  []
// Stage 2:  [1]
// Stage 3:  [1, 2]
// Stage 4:  [1, 2, 3]
// ...
// Stage 12: [1, 2, ..., 11]
// ============================================================

function resolveStageInputs(stage, completedStages) {

    let requiredStages;

    if (stage.inputStages === "ALL_PREVIOUS") {

        requiredStages = completedStages.map(
            previousStage => previousStage.id
        );

    } else {

        requiredStages = stage.inputStages;
    }

    return requiredStages.map(
        stageId => getRegisteredOutput(stageId)
    );
}

// ============================================================
// MAIN ORCHESTRATOR
// ============================================================

function main() {

    const registry = loadRegistry();

    registry.runs[RUN_ID] = {

        runId: RUN_ID,

        status: "IN_PROGRESS",

        startedAt: new Date().toISOString(),

        stages: {}
    };

    saveRegistry(registry);

    const completedStages = [];

    try {

        // Dynamically execute every configured stage.
        for (const stage of STAGES) {

            // Register running status.
            const currentRegistry = loadRegistry();

            currentRegistry.runs[RUN_ID].stages[stage.id] = {
                status: "RUNNING",
                startedAt: new Date().toISOString()
            };

            saveRegistry(currentRegistry);

            // Resolve required inputs from master JSON.
            const inputFiles = resolveStageInputs(
                stage,
                completedStages
            );

            // Execute the actual Node.js script.
            const output = executeStage(
                stage,
                inputFiles
            );

            // Register its output against this run.
            registerOutput(stage, output);

            completedStages.push(stage);

            console.log(
                `\nSUCCESS: ${stage.id}`
            );
        }

        // Mark entire run completed.
        const finalRegistry = loadRegistry();

        finalRegistry.runs[RUN_ID].status = "COMPLETED";

        finalRegistry.runs[RUN_ID].completedAt =
            new Date().toISOString();

        saveRegistry(finalRegistry);

        console.log("\n========================================");
        console.log("ORCHESTRATION COMPLETED SUCCESSFULLY");
        console.log("RUN ID:", RUN_ID);
        console.log("TOTAL STAGES:", completedStages.length);
        console.log("========================================");

    } catch (error) {

        const failedRegistry = loadRegistry();

        failedRegistry.runs[RUN_ID].status = "FAILED";

        failedRegistry.runs[RUN_ID].error =
            error.message;

        failedRegistry.runs[RUN_ID].failedAt =
            new Date().toISOString();

        saveRegistry(failedRegistry);

        console.error("\nORCHESTRATION FAILED:");
        console.error(error.message);

        process.exitCode = 1;
    }
}

main();
