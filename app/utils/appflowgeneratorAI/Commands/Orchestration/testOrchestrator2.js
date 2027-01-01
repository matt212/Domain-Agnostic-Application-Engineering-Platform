
"use strict";

const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const { randomUUID } = require("crypto");

// ============================================================
// 1. CONFIGURATION
// ============================================================

const BASE_DIR = __dirname;

const INPUT_DIR = path.join(BASE_DIR, "input");
const OUTPUT_DIR = path.join(BASE_DIR, "aiOutput");

const REGISTRY_FILE = path.join(
    BASE_DIR,
    "masterRegistry1.json"
);

const RUN_ID =
    `RUN_${Date.now()}_${randomUUID().slice(0, 6)}`;

fs.mkdirSync(OUTPUT_DIR, { recursive: true });

// ============================================================
// 2. STAGE CONFIGURATION
//
// outputMode:
//   FILE     = stage must generate exactly one output file.
//   DATABASE = stage performs a database operation.
//
// inputStages:
//   "ALL_PREVIOUS" = pass all preceding FILE outputs.
//   []              = no previous stage inputs.
//   ["STAGE_11"]    = pass a specific stage output.
//
// inputFiles:
//   Additional explicitly configured input files.
//
// env:
//   Environment variables passed to the child process.
// ============================================================

const STAGES = [

    {
        id: "STAGE_11",
        script: "dummyStage11.js",
        outputMode: "FILE",
        outputPrefix: "merged_information_requirements_",

        inputStages: [],
        inputFiles: [],

        env: {
            RUN_ID: "RUN_1798660378917_20dc9k"
        }
    },

    {
        id: "STAGE_12",
        script: "dummyStage12.js",
        outputMode: "FILE",
        outputPrefix: "information_requirements_structural_validation-",

        inputStages: "ALL_PREVIOUS",

        inputFiles: [
            "7.7.0.8.Derive_Information_Requirements.31-12-26_12:18pm.md"
        ],

        env: {
            RUN_ID: "RUN_1798660378917_20dc9a"
        }
    },

    {
        id: "STAGE_13",
        script: "dummyStage13.js",
        outputMode: "FILE",
        outputPrefix: "8.0.3.",

        inputStages: "ALL_PREVIOUS",
        inputFiles: [],

        env: {
            RUN_ID: "RUN_1798660378917_20dc9a"
        }
    },

    {
        id: "STAGE_14",
        script: "dummyStage14.js",
        outputMode: "DATABASE",

        inputStages: "ALL_PREVIOUS",
        inputFiles: [],

        env: {}
    }

];

// ============================================================
// 3. MASTER REGISTRY
// ============================================================

function loadRegistry() {

    if (!fs.existsSync(REGISTRY_FILE)) {
        return { runs: {} };
    }

    const content = fs.readFileSync(
        REGISTRY_FILE,
        "utf8"
    );

    const registry = JSON.parse(content);

    if (!registry.runs) {
        registry.runs = {};
    }

    return registry;
}

function saveRegistry(registry) {

    const tempFile = `${REGISTRY_FILE}.tmp`;

    fs.writeFileSync(
        tempFile,
        JSON.stringify(registry, null, 2),
        "utf8"
    );

    fs.renameSync(
        tempFile,
        REGISTRY_FILE
    );
}

// ============================================================
// 4. FILESYSTEM SNAPSHOT
//
// Detects newly created and modified files.
// ============================================================

function getOutputSnapshot() {

    const snapshot = {};

    for (const filename of fs.readdirSync(OUTPUT_DIR)) {

        const fullPath = path.join(
            OUTPUT_DIR,
            filename
        );

        const stats = fs.statSync(fullPath);

        if (!stats.isFile()) {
            continue;
        }

        snapshot[filename] = {
            size: stats.size,
            mtimeMs: stats.mtimeMs
        };
    }

    return snapshot;
}

// ============================================================
// 5. DETECT STAGE OUTPUT
// ============================================================

function detectStageOutput(stage, beforeSnapshot) {

    if (!stage.outputPrefix) {

        throw new Error(
            `Missing outputPrefix configuration for ${stage.id}`
        );
    }

    const afterSnapshot = getOutputSnapshot();

    const changedFiles = Object.keys(afterSnapshot).filter(
        filename => {

            if (!filename.startsWith(stage.outputPrefix)) {
                return false;
            }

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
            `Expected exactly one output for ${stage.id}. ` +
            `Found ${changedFiles.length}: ${changedFiles.join(", ")}`
        );
    }

    const filename = changedFiles[0];

    const outputPath = path.join(
        OUTPUT_DIR,
        filename
    );

    return {
        filename,
        path: outputPath
    };
}

// ============================================================
// 6. EXECUTION TIME FORMATTER
// ============================================================

function formatDuration(durationMs) {

    const totalMs = Math.round(durationMs);

    const totalSeconds = Math.floor(totalMs / 1000);

    const hours = Math.floor(totalSeconds / 3600);

    const minutes = Math.floor(
        (totalSeconds % 3600) / 60
    );

    const seconds = totalSeconds % 60;

    const milliseconds = totalMs % 1000;

    return (
        `${hours}h ${minutes}m ` +
        `${seconds}s ${milliseconds}ms`
    );
}

// ============================================================
// 7. EXECUTE STAGE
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

    const outputMode = stage.outputMode || "FILE";

    if (!["FILE", "DATABASE"].includes(outputMode)) {

        throw new Error(
            `Unsupported output mode '${outputMode}' for ${stage.id}`
        );
    }

    console.log("\n========================================");
    console.log(`EXECUTING ${stage.id}`);
    console.log("SCRIPT:", stage.script);
    console.log("OUTPUT MODE:", outputMode);
    console.log("INPUT FILE COUNT:", inputFiles.length);
    console.log("========================================");

    inputFiles.forEach((file, index) => {

        console.log(
            `INPUT ${index + 1}: ${file}`
        );

    });

    const beforeSnapshot = getOutputSnapshot();

    const startTime = Date.now();

    const startedAt = new Date(
        startTime
    ).toISOString();

    try {

        // ----------------------------------------------------
        // EXECUTE CHILD PROCESS
        // ----------------------------------------------------

        execFileSync(
            process.execPath,
            [
                scriptPath,
                ...inputFiles
            ],
            {
                cwd: BASE_DIR,

                stdio: "inherit",

                encoding: "utf8",

                env: {
                    ...process.env,
                    ...(stage.env || {})
                }
            }
        );

        const endTime = Date.now();

        const completedAt = new Date(
            endTime
        ).toISOString();

        const durationMs = endTime - startTime;

        // ----------------------------------------------------
        // HANDLE OUTPUT BASED ON OUTPUT MODE
        // ----------------------------------------------------

        let output = null;

        if (outputMode === "DATABASE") {

            console.log(
                `\n${stage.id} completed successfully.`
            );

            console.log("OUTPUT TYPE: DATABASE");
            console.log("FILE OUTPUT: NOT REQUIRED");

        } else {

            output = detectStageOutput(
                stage,
                beforeSnapshot
            );

            console.log(
                "\nOUTPUT DETECTED:",
                output.filename
            );
        }

        // ----------------------------------------------------
        // EXECUTION SUMMARY
        // ----------------------------------------------------

        console.log("STARTED AT:", startedAt);

        console.log("COMPLETED AT:", completedAt);

        console.log(
            "EXECUTION TIME:",
            formatDuration(durationMs)
        );

        // ----------------------------------------------------
        // RETURN EXECUTION RESULT
        // ----------------------------------------------------

        return {

            outputMode,

            output,

            startedAt,

            completedAt,

            durationMs,

            duration: formatDuration(durationMs)

        };

    } catch (error) {

        const endTime = Date.now();

        error.execution = {

            startedAt,

            failedAt: new Date(
                endTime
            ).toISOString(),

            durationMs: endTime - startTime,

            duration: formatDuration(
                endTime - startTime
            )

        };

        throw error;
    }
}

// ============================================================
// 8. REGISTER STAGE OUTPUT
// ============================================================

function registerOutput(stage, result) {

    const registry = loadRegistry();

    const run = registry.runs[RUN_ID];

    if (!run) {

        throw new Error(
            `Orchestration run not found: ${RUN_ID}`
        );
    }

    const output = result.output;

    const stageRegistryEntry = {

        status: "COMPLETED",

        outputMode: result.outputMode,

        startedAt: result.startedAt,

        completedAt: result.completedAt,

        durationMs: result.durationMs,

        duration: result.duration,

        output: result.outputMode === "DATABASE"
            ? null
            : {
                filename: output.filename,

                path: path.relative(
                    BASE_DIR,
                    output.path
                )
            }

    };

    run.stages[stage.id] = stageRegistryEntry;

    saveRegistry(registry);

    console.log(
        `\nREGISTERED OUTPUT: ${stage.id}`
    );

    if (result.outputMode === "DATABASE") {

        console.log("OUTPUT TYPE: DATABASE");

    } else {

        console.log(
            "OUTPUT FILE:",
            output.filename
        );

        console.log(
            "OUTPUT PATH:",
            output.path
        );
    }
}

// ============================================================
// 9. RETRIEVE REGISTERED OUTPUT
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

    if (stage.outputMode === "DATABASE") {

        throw new Error(
            `${stageId} is a DATABASE stage and has no file output.`
        );
    }

    if (!stage.output?.path) {

        throw new Error(
            `Output path missing from registry for ${stageId}`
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
        `RETRIEVED FROM MASTER JSON: ${stageId}`
    );

    console.log(
        "INPUT PATH:",
        outputPath
    );

    return outputPath;
}

// ============================================================
// 10. RESOLVE STAGE INPUTS
//
// ALL_PREVIOUS:
// Pass only preceding FILE stage outputs.
//
// DATABASE stages are excluded because they do not generate
// filesystem artifacts.
// ============================================================

function resolveStageInputs(stage, completedStages) {

    const configuredFiles = stage.inputFiles || [];

    let requiredStages;

    if (stage.inputStages === "ALL_PREVIOUS") {

        requiredStages = completedStages

            .filter(previousStage =>
                (previousStage.outputMode || "FILE") === "FILE"
            )

            .map(previousStage => previousStage.id);

    } else {

        requiredStages = stage.inputStages || [];

    }

    const previousStageFiles = requiredStages.map(
        stageId => getRegisteredOutput(stageId)
    );

    return [
        ...previousStageFiles,
        ...configuredFiles
    ];
}

// ============================================================
// 11. INITIALISE ORCHESTRATION RUN
// ============================================================

function initialiseRun(startedAt) {

    const registry = loadRegistry();

    registry.runs[RUN_ID] = {

        runId: RUN_ID,

        status: "IN_PROGRESS",

        startedAt,

        stages: {}

    };

    saveRegistry(registry);
}

// ============================================================
// 12. UPDATE FAILED STAGE
// ============================================================

function registerFailedStage(
    stage,
    error,
    fallbackStartedAt,
    failedAt
) {

    const registry = loadRegistry();

    const run = registry.runs[RUN_ID];

    if (!run) {
        return;
    }

    run.stages[stage.id] = {

        status: "FAILED",

        outputMode: stage.outputMode || "FILE",

        startedAt:
            error.execution?.startedAt ||
            fallbackStartedAt,

        failedAt:
            error.execution?.failedAt ||
            failedAt,

        durationMs:
            error.execution?.durationMs ?? null,

        duration:
            error.execution?.duration ?? null,

        error: error.message

    };

    saveRegistry(registry);
}

// ============================================================
// 13. MAIN ORCHESTRATOR
// ============================================================

function main() {

    const runStartTime = Date.now();

    const runStartHr = process.hrtime.bigint();

    const startedAt = new Date(
        runStartTime
    ).toISOString();

    initialiseRun(startedAt);

    const completedStages = [];

    let currentStage = null;

    let currentStageStartedAt = null;

    try {

        // ----------------------------------------------------
        // EXECUTE CONFIGURED STAGES
        // ----------------------------------------------------

        for (const stage of STAGES) {

            currentStage = stage;

            currentStageStartedAt = new Date().toISOString();

            // -----------------------------------------------
            // REGISTER RUNNING STATUS
            // -----------------------------------------------

            const registry = loadRegistry();

            registry.runs[RUN_ID].stages[stage.id] = {

                status: "RUNNING",

                outputMode: stage.outputMode || "FILE",

                startedAt: currentStageStartedAt

            };

            saveRegistry(registry);

            // -----------------------------------------------
            // RESOLVE INPUT FILES
            // -----------------------------------------------

            const inputFiles = resolveStageInputs(
                stage,
                completedStages
            );

            // -----------------------------------------------
            // EXECUTE STAGE
            // -----------------------------------------------

            const result = executeStage(
                stage,
                inputFiles
            );

            // -----------------------------------------------
            // REGISTER RESULT
            // -----------------------------------------------

            registerOutput(
                stage,
                result
            );

            completedStages.push(stage);

            console.log(
                `\nSUCCESS: ${stage.id}`
            );

            currentStage = null;
            currentStageStartedAt = null;
        }

        // ----------------------------------------------------
        // ORCHESTRATION COMPLETED
        // ----------------------------------------------------

        const runEndTime = Date.now();

        const completedAt = new Date(
            runEndTime
        ).toISOString();

        const durationMs = Math.round(
            Number(
                process.hrtime.bigint() - runStartHr
            ) / 1_000_000
        );

        const registry = loadRegistry();

        const run = registry.runs[RUN_ID];

        run.status = "COMPLETED";

        run.completedAt = completedAt;

        run.durationMs = durationMs;

        run.duration = formatDuration(durationMs);

        run.totalStages = completedStages.length;

        run.completedStages = completedStages.length;

        saveRegistry(registry);

        // ----------------------------------------------------
        // SUCCESS SUMMARY
        // ----------------------------------------------------

        console.log("\n========================================");
        console.log("ORCHESTRATION COMPLETED SUCCESSFULLY");
        console.log("========================================");

        console.log("RUN ID:", RUN_ID);

        console.log(
            "TOTAL STAGES:",
            completedStages.length
        );

        console.log("STARTED AT:", startedAt);

        console.log("COMPLETED AT:", completedAt);

        console.log(
            "TOTAL EXECUTION TIME:",
            formatDuration(durationMs)
        );

        console.log("========================================");

    } catch (error) {

        // ----------------------------------------------------
        // ORCHESTRATION FAILED
        // ----------------------------------------------------

        const runEndTime = Date.now();

        const failedAt = new Date(
            runEndTime
        ).toISOString();

        const durationMs = Math.round(
            Number(
                process.hrtime.bigint() - runStartHr
            ) / 1_000_000
        );

        const registry = loadRegistry();

        const run = registry.runs[RUN_ID];

        run.status = "FAILED";

        run.error = error.message;

        run.failedAt = failedAt;

        run.durationMs = durationMs;

        run.duration = formatDuration(durationMs);

        run.totalStages = STAGES.length;

        run.completedStages = completedStages.length;

        if (currentStage) {

            registerFailedStage(
                currentStage,
                error,
                currentStageStartedAt,
                failedAt
            );

        }

        const failedRegistry = loadRegistry();

        saveRegistry(failedRegistry);

        // ----------------------------------------------------
        // FAILURE SUMMARY
        // ----------------------------------------------------

        console.error("\n========================================");
        console.error("ORCHESTRATION FAILED");
        console.error("========================================");

        console.error("RUN ID:", RUN_ID);

        console.error(
            "FAILED STAGE:",
            currentStage?.id ?? "UNKNOWN"
        );

        console.error("STARTED AT:", startedAt);

        console.error("FAILED AT:", failedAt);

        console.error(
            "TOTAL EXECUTION TIME:",
            formatDuration(durationMs)
        );

        console.error("ERROR:", error.message);

        console.error("========================================");

        process.exitCode = 1;
    }
}

// ============================================================
// 14. START
// ============================================================

main();
