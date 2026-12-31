
'use strict';

/**
 * ============================================================================
 * DOMAIN-AGNOSTIC TECHNO-FUNCTIONAL INFORMATION REQUIREMENTS ELABORATION
 * ============================================================================
 *
 * PROCESS:
 * 1. Discover latest business-context input files.
 * 2. Read business objects, actors, responsibilities, relationships,
 *    activities and parent information requirements.
 * 3. Extract domain and niche.
 * 4. Build the techno-functional elaboration prompt.
 * 5. Execute Qwen once and wait for completion.
 * 6. Extract the final assistant response.
 * 7. Save the complete assistant response without parsing or validating it.
 *
 * REUSABILITY:
 * - Input files are resolved using filename prefixes.
 * - New timestamped files can be used without changing exact filenames.
 * - The response is not tied to a JavaScript validation schema.
 *
 * ============================================================================
 */

const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

// ============================================================================
// 1. CONFIGURATION
// ============================================================================

const CONFIG = {
  PATHS: {
    PROJECT_ROOT: path.resolve(__dirname, '../../../../../../'),
    OUTPUT_RELATIVE_DIR: 'app/utils/appflowgeneratorAI/commands/Orchestration/aiOutput/',

    TMP_RELATIVE_DIR:
      'app/utils/appflowgeneratorAI/promptFile',

    EXPORT_PREFIX:
      '7.7.0.11.Derive_Information_Requirements'
  },

  MODEL: {
    EXEC_BINARY: 'llama-cli',
   // IDENTIFIER: 'unsloth/Qwen3.5-4B-GGUF',
    IDENTIFIER: 'unsloth/Qwen3.5-9B-GGUF',
    NGL: '0',
    CONTEXT_SIZE: '24576',
    MAX_OUTPUT_TOKENS: '8192',
    BATCH_SIZE: '512',
    THREADS: '8',
    REASONING_MODE: 'off'
  },

  DISCOVERY: {
    SINGLE_GENERATION: true
  },

  SCANNING_PATTERNS: {
    STAGE_1_OBJECTS:
      '7.6 Business Objects.',

    STAGE_2_ACTORS:
      '7.7.1 Actors_list.',

    STAGE_3_RESPONSIBILITIES:
      '7.7.0.4.Derive_Actors_Roles_Resonsibility_Authorization.',

    STAGE_4_RELATIONSHIPS:
      '7.7.0.5.Derive_ACTOR_BUSINESS_OBJECT_RELATIONSHIP.',

    STAGE_5_ACTIVITIES:
      '7.7.0.6.Derive_ACTOR_BUSINESS_Activities.',

    STAGE_6_INFORMATION_REQUIREMENTS:
      '7.7.0.8.Derive_Information_Requirements.05-11-26_03:40pm.md'
  }
};

const OUTPUT_DIR = path.join(
  CONFIG.PATHS.PROJECT_ROOT,
  CONFIG.PATHS.OUTPUT_RELATIVE_DIR
);

const TEMP_DIR = path.join(
  CONFIG.PATHS.PROJECT_ROOT,
  CONFIG.PATHS.TMP_RELATIVE_DIR
);

// ============================================================================
// 2. FILE DISCOVERY
// ============================================================================

function resolveLatestStageFile(directory, prefix) {
  if (!fs.existsSync(directory)) {
    return null;
  }

  const files = fs.readdirSync(directory)
    .filter(file => file.startsWith(prefix))
    .filter(file => /\.(md|txt|json)$/i.test(file))
    .map(file => {
      const fullPath = path.join(directory, file);

      return {
        path: fullPath,
        modified: fs.statSync(fullPath).mtimeMs
      };
    })
    .sort((a, b) => b.modified - a.modified);

  return files.length ? files[0].path : null;
}

function resolveInputFiles() {
  const patterns = CONFIG.SCANNING_PATTERNS;

  const files = {
    businessObjects: resolveLatestStageFile(
      OUTPUT_DIR,
      patterns.STAGE_1_OBJECTS
    ),

    actors: resolveLatestStageFile(
      OUTPUT_DIR,
      patterns.STAGE_2_ACTORS
    ),

    actorResponsibilities: resolveLatestStageFile(
      OUTPUT_DIR,
      patterns.STAGE_3_RESPONSIBILITIES
    ),

    actorBusinessObjectRelationships: resolveLatestStageFile(
      OUTPUT_DIR,
      patterns.STAGE_4_RELATIONSHIPS
    ),

    businessActivities: resolveLatestStageFile(
      OUTPUT_DIR,
      patterns.STAGE_5_ACTIVITIES
    ),

    informationRequirements: resolveLatestStageFile(
      OUTPUT_DIR,
      patterns.STAGE_6_INFORMATION_REQUIREMENTS
    )
  };

  const missingFiles = Object.entries(files)
    .filter(([, filePath]) => !filePath)
    .map(([name]) => name);

  if (missingFiles.length > 0) {
    throw new Error(
      `Required input files not found: ${missingFiles.join(', ')}`
    );
  }

  console.log('\n========== INPUT FILES ==========');

  for (const [name, filePath] of Object.entries(files)) {
    console.log(`${name}: ${path.basename(filePath)}`);
  }

  return files;
}

// ============================================================================
// 3. READ INPUT FILES
// ============================================================================

function readInputFiles(files) {
  return {
    objects: fs.readFileSync(files.businessObjects, 'utf8'),

    actors: fs.readFileSync(files.actors, 'utf8'),

    responsibilities: fs.readFileSync(
      files.actorResponsibilities,
      'utf8'
    ),

    relationships: fs.readFileSync(
      files.actorBusinessObjectRelationships,
      'utf8'
    ),

    activities: fs.readFileSync(
      files.businessActivities,
      'utf8'
    ),

    informationRequirements: fs.readFileSync(
      files.informationRequirements,
      'utf8'
    )
  };
}

// ============================================================================
// 4. EXTRACT DOMAIN, NICHE AND BUSINESS OBJECT CONTENT
// ============================================================================

function extractJsonContent(rawContent) {
  const content = String(rawContent || '').trim();

  // First try parsing the complete content.
  try {
    return JSON.parse(content);
  } catch (_) {
    // Continue to extract JSON if the file contains surrounding text.
  }

  // Remove an optional Markdown JSON code fence.
  const cleaned = content
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch (_) {
    throw new Error(
      'Business Objects input could not be parsed as JSON.'
    );
  }
}

function extractDomain_Niche_Main_Content(objectsData)
{
    
        
        const result = repairJSON(objectsData);
        
        let interim = (result.data)
console.log("reparied---")
        console.log(result.data)

        let domain=interim.domain
        let niche=interim.niche
        let base1=
        {
            primarydataset:{
            domain:domain,
            niche:niche
            }
        }
        delete interim.domain;
        delete interim.niche;
        base1.mainContent=interim
        //JSON.stringify(base1,null,4)
        
        return base1
}

function repairJSON(input) {

    if (typeof input !== "string") {
        throw new TypeError("Input must be a JSON string.");
    }

    // Remove Markdown JSON code fences, if present.
    let text = input
        .replace(/^\s*```(?:json)?\s*/i, "")
        .replace(/\s*```\s*$/, "")
        .trim();

    // First attempt: parse without modification.
    try {
        const parsed = JSON.parse(text);

        return {
            success: true,
            repaired: false,
            data: parsed,
            json: JSON.stringify(parsed, null, 2)
        };

    } catch (error) {
        // Continue with structural repair.
    }

    // Remove trailing commas before closing brackets/braces.
    text = text.replace(/,\s*([}\]])/g, "$1");

    const stack = [];

    let inString = false;
    let escaped = false;

    // Scan characters while respecting JSON strings.
    for (let i = 0; i < text.length; i++) {

        const char = text[i];

        if (inString) {

            if (escaped) {
                escaped = false;
                continue;
            }

            if (char === "\\") {
                escaped = true;
                continue;
            }

            if (char === '"') {
                inString = false;
            }

            continue;
        }

        if (char === '"') {
            inString = true;
            continue;
        }

        if (char === "{") {
            stack.push("}");
        } else if (char === "[") {
            stack.push("]");
        } else if (char === "}" || char === "]") {

            if (stack[stack.length - 1] === char) {
                stack.pop();
            } else {
                throw new Error(
                    `Mismatched closing character '${char}' at position ${i}. Automatic repair is unsafe.`
                );
            }
        }
    }

    // Close an unfinished string.
    if (inString) {
        if (escaped) {
            text += "\\";
        }

        text += '"';
    }

    // Close remaining open objects and arrays in reverse order.
    while (stack.length > 0) {
        text += stack.pop();
    }

    // Final validation.
    try {

        const parsed = JSON.parse(text);

        return {
            success: true,
            repaired: true,
            data: parsed,
            json: JSON.stringify(parsed, null, 2)
        };

    } catch (error) {

        return {
            success: false,
            repaired: false,
            error: error.message,
            original: input,
            attemptedRepair: text
        };
    }
}

// ============================================================================
// 5. BUILD BUSINESS CONTEXT
// ============================================================================

function buildBaseContext() {
  


const objectsMatrixContent = traverse();

console.log("asratertaaaaaa")
console.log(objectsMatrixContent)
console.log("aaaaaaa")

let cleanJsonArray1=extractDomain_Niche_Main_Content(objectsMatrixContent.businessObjects)


let base ={
  domain:cleanJsonArray1.primarydataset.domain,
  niche:cleanJsonArray1.primarydataset.niche,
  business_objects:cleanJsonArray1.mainContent,
  actor_fields:objectsMatrixContent.actorsListObjects,
  actor_responsibilities:objectsMatrixContent.actorsRespListObjects,
  actor_business_object_relationships:objectsMatrixContent.actorsRelationShip,
  business_activities:objectsMatrixContent.businessActivitiesObjects,
  information_system:objectsMatrixContent.informationRequirementsObjects
  //topologyExistingPreciseContent:getmermaidcontent()
}


  return {
    domain: base.domain,
    niche: base.niche,
    business_objects: base.business_objects,

    actor_fields: base.actor_fields,

    actor_responsibilities: base.actor_responsibilities,

    actor_business_object_relationships: base.actor_business_object_relationships,

    business_activities: base.business_activities,

    information_system: base.information_system
  };
}

function traverse()
{
    console.log(process.argv)
const inputPath = process.argv[2];
const inputPath1 = process.argv[3];
const inputPath2 = process.argv[4];
const inputPath3 = process.argv[5];
const inputPath4 = process.argv[6];
const inputPath5 = process.argv[7];



if (!inputPath) {
    throw new Error("Input file path was not supplied.");
}


const content = fs.readFileSync(inputPath, "utf8");
const content1 = fs.readFileSync(inputPath1, "utf8");
const content2 = fs.readFileSync(inputPath2, "utf8");
const content3 = fs.readFileSync(inputPath3, "utf8");
const content4 = fs.readFileSync(inputPath4, "utf8");
const content5 = fs.readFileSync(inputPath5, "utf8");
console.log("\nSTAGE 2 READ FILE CONTENT:");

console.log("\nEXTRACTED BUSINESS OBJECTS:");

let  businessObjects = extractAssistantResponse(content);
let  actorsListObjects = extractAssistantResponse(content1);
let  actorsRespListObjects = extractAssistantResponse(content2);
let  actorsRelationShip = extractAssistantResponse(content3);
let  businessActivitiesObjects = extractAssistantResponse(content4);
let  informationRequirementsObjects = extractAssistantResponse(content5);


return {    
businessObjects: businessObjects,
actorsListObjects: actorsListObjects,
actorsRespListObjects: actorsRespListObjects,
actorsRelationShip: actorsRelationShip,
businessActivitiesObjects:businessActivitiesObjects,
informationRequirementsObjects:informationRequirementsObjects
};

function extractAssistantResponse(text) {
    const match = text.match(/^\s*Assistant:\s*/im);

    if (!match) {
        return text.trim();
    }

    return text.slice(match.index + match[0].length).trim();
}
}
// ============================================================================
// 6. BUILD TECHNO-FUNCTIONAL INFORMATION REQUIREMENTS PROMPT
// ============================================================================

function buildInformationRequirementsPrompt(base) {
  return `
You are a Senior Business Analyst, Domain Specialist and Business Information Architect.

Your task is to perform first-time discovery of functional business rules and information validation requirements for every supplied Information Requirement.

Think critically, apply domain expertise and examine the supplied business context. Use the information as a discovery baseline, not as a closed set of facts.

Your objective is to discover essential, real-world business conditions and information checks that the application must support.

# 1. INPUT CONTEXT

**Domain:**
${base.domain}

**Niche:**
${base.niche}

### 2.1 Existing Business Objects
${JSON.stringify(base.business_objects, null, 2)}

### 2.2 Existing Business Actors
${base.actor_fields}

### 2.3 Actor Responsibilities and Authorizations
${base.actor_responsibilities}

### 2.4 Actor and Business Object Relationships
${base.actor_business_object_relationships}

### 2.5 Existing Business Activities
${base.business_activities}

### 2.6 Information Requirements
${JSON.stringify(base.information_system, null, 2)}

# 2. DISCOVERY APPROACH

Analyse each Information Requirement independently, using the following questions as an internal reasoning checklist. Do not output the questions or your reasoning.

## A. FUNCTIONAL RULE DISCOVERY

Determine the business conditions governing the required information.

Ask:

1. What business purpose does this information serve?
2. What business conditions govern its creation or initial availability?
3. Under what circumstances can the information be modified or updated?
4. What conditions must be satisfied before it can be used?
5. Are there business constraints governing permissible values or states?
6. Does the information depend on another business object or related information?
7. Must changes to related information affect this requirement?
8. Which actors can create, modify, approve or maintain this information?
9. Are there ownership or authorisation conditions relevant to its maintenance?
10. What business conditions must remain true throughout its lifecycle?
11. What happens when the required business condition is not satisfied?
12. Are there domain-specific obligations or constraints that are essential to this information?

Generate distinct functional rules only where the business context supports them.

## B. INFORMATION VALIDATION DISCOVERY

Determine what must be checked to establish that the information is fit for its intended business purpose.

Ask:

1. What information must be present for this requirement to be meaningful?
2. Which fields or attributes are essential?
3. What makes the supplied information valid for this business context?
4. Are there permissible value, format or range constraints?
5. Must values be consistent with related business objects?
6. Are there dependencies between attributes that must be checked?
7. Can duplicate, conflicting or contradictory information occur?
8. Does the information need to be checked against its current business status?
9. What conditions could make previously valid information invalid?
10. Are there domain-specific integrity or compliance checks?
11. What must be rejected, flagged or corrected when validation fails?
12. Which checks are essential before the information is accepted or used?

Generate distinct validations only where they provide meaningful protection against incorrect or unusable information.

# 3. CROSS-CONTEXT REASONING

Use the supplied context to strengthen discovery:

- **Business objects:** Identify relevant attributes, relationships, dependencies and integrity conditions.
- **Actors:** Identify relevant business ownership and authorised information operations.
- **Responsibilities and authorisations:** Determine who can maintain or act upon the information.
- **Business activities:** Identify the business events and conditions that create, change or consume the information.
- **Information requirements:** Establish the intended business purpose and required information coverage.

Consider implicit business requirements that a knowledgeable domain analyst would reasonably identify, even if they are not explicitly stated.

Do not assume every actor, object or activity is relevant to every Information Requirement.

# 4. FINDING QUALITY AND RELEVANCE

Apply these rules to every finding:

1. It must directly govern or validate the respective Information Requirement.
2. It must express a distinct and meaningful business condition.
3. It must be logically defensible using supplied context or established domain knowledge.
4. It must describe a business requirement, not an implementation solution.
5. It must be specific enough to guide subsequent application requirements discovery.
6. Combine related conditions when they can be expressed without losing meaning.
7. Remove duplicate, overlapping, generic and low-value findings.

Do not invent organisation-specific policies, exact thresholds, formulas, timings, penalties, approval hierarchies or technical mechanisms.

Where a business policy is unknown, express the underlying requirement generically rather than inventing a value or decision.

Do not introduce unnecessary automation, optimisation, notifications, integrations, financial decisions or workflow behaviour.

# 5. OUTPUT LENGTH AND GENERATION CONTROL

- Discover all materially relevant functional rules and validations.
- Do not impose a fixed number or minimum count of findings.
- Do not limit discovery to one finding per category.
- Both categories are mandatory for every Information Requirement.
- Each individual finding must contain no more than 120 characters, including spaces.
- Use one concise, self-contained business statement per finding.
- Preserve logical meaning; do not use vague abbreviations or remove essential conditions.
- Do not include explanations, examples, reasoning or recommendations.
- Do not split one logical condition into multiple findings simply to meet the character limit.
- Do not generate additional findings merely to increase coverage.

If no distinct condition is found, identify the most fundamental business rule or validation logically required by the Information Requirement. Do not invent an unsupported policy.

# 6. OUTPUT STRUCTURE

Return exactly one object for every input Information Requirement, preserving the original order and exact requirement name or description.

Required JSON structure:

[
  {
    "information_requirement": "Exact input requirement name or description",
    "functional_rules": [
      "Concise business rule",
      "Another distinct business rule, if applicable"
    ],
    "information_validation": [
      "Concise validation check",
      "Another distinct validation, if applicable"
    ]
  }
]

# 7. STRICT OUTPUT CONSTRAINTS

- Return valid JSON only.
- Return exactly one object per input Information Requirement.
- Preserve the input order and requirement names.
- Include exactly these three properties in every object.
- Both functional_rules and information_validation must be arrays.
- Both arrays must contain at least one finding.
- Every finding must be 120 characters or fewer.
- Do not add IDs, parent IDs, information_flow or additional properties.
- Do not omit any Information Requirement.
- Do not output the internal reasoning or discovery questions.
- Do not include Markdown, explanations or text outside the JSON array.

Prioritise business correctness, meaningful discovery and logical completeness over the quantity of generated content.
  `
}

// ============================================================================
// 7. EXECUTE QWEN - SINGLE GENERATION
// ============================================================================

function runLlamaGeneration(prompt, tempDirectory) {
  return new Promise((resolve, reject) => {
    const stamp = `${Date.now()}`;

    const promptPath = path.join(
      tempDirectory,
      `information_requirements_prompt_${stamp}.txt`
    );

    const responsePath = path.join(
      tempDirectory,
      `information_requirements_response_${stamp}.txt`
    );

    fs.mkdirSync(tempDirectory, { recursive: true });

    fs.writeFileSync(promptPath, prompt, 'utf8');

    const args = [
      '-hf', CONFIG.MODEL.IDENTIFIER,
      '-ngl', CONFIG.MODEL.NGL,
      '--single-turn',
      '-c', CONFIG.MODEL.CONTEXT_SIZE,
      '-b', CONFIG.MODEL.BATCH_SIZE,
      '-t', CONFIG.MODEL.THREADS,
      '--reasoning', CONFIG.MODEL.REASONING_MODE,
      '--log-disable',
      '-n', CONFIG.MODEL.MAX_OUTPUT_TOKENS,
      '-f', promptPath,
      '-o', responsePath
    ];

    const startedAt = Date.now();

    console.log('\n========== MODEL GENERATION ==========');
    console.log(`Model: ${CONFIG.MODEL.IDENTIFIER}`);
    console.log('Generation: Single pass');
    console.log('Waiting for llama-cli to finish...');

    execFile(
      CONFIG.MODEL.EXEC_BINARY,
      args,
      {
        maxBuffer: 50 * 1024 * 1024
      },
      (error, stdout, stderr) => {
        try {
          const elapsedSeconds = (
            (Date.now() - startedAt) / 1000
          ).toFixed(1);

          if (error) {
            throw new Error(
              `llama-cli execution failed:\n${error.message}\n${stderr || ''}`
            );
          }

          if (!fs.existsSync(responsePath)) {
            throw new Error(
              'llama-cli did not create the response file.'
            );
          }

          const rawResponse = fs.readFileSync(
            responsePath,
            'utf8'
          );

          if (!rawResponse.trim()) {
            throw new Error(
              'llama-cli generated an empty response.'
            );
          }

          console.log(
            `Generation completed in ${elapsedSeconds} seconds.`
          );

          console.log(
            `Raw response length: ${rawResponse.length} characters`
          );

          cleanup();

          resolve(rawResponse);

        } catch (generationError) {
          cleanup();
          reject(generationError);
        }
      }
    );

    function cleanup() {
      for (const filePath of [promptPath, responsePath]) {
        try {
          if (fs.existsSync(filePath)) {
            fs.unlinkSync(filePath);
          }
        } catch (error) {
          console.warn(
            `Temporary file cleanup warning: ${error.message}`
          );
        }
      }
    }
  });
}

// ============================================================================
// 8. EXTRACT ASSISTANT RESPONSE
// ============================================================================


function extractAssistantResponse(rawResponse) {
  const response = String(rawResponse || '');

  if (!response.trim()) {
    throw new Error('Raw model response is empty.');
  }

  /**
   * Recognizes standalone assistant message headers:
   *
   * assistant
   * assistant:
   * <|im_start|>assistant
   * <|im_start|>assistant:
   *
   * Search backwards, but skip markers that have no actual
   * response content after them.
   */

  const assistantMarker =
    /(?:^|\r?\n)[ \t]*(?:<\|im_start\|>)?assistant(?::)?[ \t]*(?:\r?\n)/gi;

  const matches = [...response.matchAll(assistantMarker)];

  if (!matches.length) {
    throw new Error(
      'No standalone assistant response marker found.'
    );
  }

  // Examine markers from the end towards the beginning.
  for (let i = matches.length - 1; i >= 0; i--) {
    const match = matches[i];

    const responseStart =
      match.index + match[0].length;

    let candidate = response
      .slice(responseStart)
      .trim();

    // Skip empty assistant headers.
    if (!candidate) {
      continue;
    }

    // Remove a trailing conversation terminator, if present.
    candidate = candidate
      .replace(/\s*(?:<\|im_end\|>|<\|end_of_turn\|>|<\|fim_suffix\|>)\s*$/i, '')
      .trim();

    // Skip markers followed only by an empty terminator.
    if (!candidate) {
      continue;
    }

    console.log('\n========== ASSISTANT RESPONSE EXTRACTION ==========');

    console.log(`Assistant markers found: ${matches.length}`);
    console.log(`Selected marker: ${i + 1}`);
    console.log(`Removed preceding characters: ${responseStart}`);
    console.log(`Extracted response characters: ${candidate.length}`);

    return candidate;
  }

  throw new Error(
    'Assistant markers were found, but none contained response content.'
  );
}


// ============================================================================
// 9. OUTPUT FILE PATH
// ============================================================================

function generateOutputFilePath() {
  const now = new Date();

  const day = String(now.getDate()).padStart(2, '0');

  const month = String(now.getMonth() + 1).padStart(2, '0');

  const year = String(now.getFullYear()).slice(-2);

  let hours = now.getHours();

  const minutes = String(now.getMinutes()).padStart(2, '0');

  const ampm = hours >= 12 ? 'pm' : 'am';

  hours = hours % 12 || 12;

  const formattedHours = String(hours).padStart(2, '0');

  const timestamp =
    `${day}-${month}-${year}_${formattedHours}:${minutes}${ampm}`;


  return path.join(
    OUTPUT_DIR,
    `${CONFIG.PATHS.EXPORT_PREFIX}.${timestamp}.md`
  );
}

// ============================================================================
// 10. SAVE COMPLETE ASSISTANT RESPONSE
// ============================================================================

function saveResponseToFile(response, outputPath) {
  fs.mkdirSync(path.dirname(outputPath), {
    recursive: true
  });

  // Save the complete extracted response without parsing,
  // restructuring, validating or filtering its content.

  fs.writeFileSync(
    outputPath,
    response,
    'utf8'
  );

  const stats = fs.statSync(outputPath);

  console.log('\n========== OUTPUT SAVED ==========');
  console.log(`File: ${outputPath}`);
  console.log(`Size: ${stats.size} bytes`);

  return outputPath;
}

// ============================================================================
// 11. MAIN EXECUTION
// ============================================================================

async function generateSemanticBlueprintAI() {
  try {
    console.log('\n');
    console.log('====================================================');
    console.log(' TECHNO-FUNCTIONAL INFORMATION REQUIREMENTS');
    console.log('====================================================');

    

    // 3. Build business context.
    const base = buildBaseContext();

    console.log('\n========== BUSINESS CONTEXT ==========');
    console.log(`Domain: ${base.domain}`);
    console.log(`Niche: ${base.niche}`);

    // 4. Build complete prompt.
    const prompt = buildInformationRequirementsPrompt(base);

    if (!prompt || !prompt.trim()) {
      throw new Error('Prompt generation returned empty content.');
    }

    console.log('\n========== PROMPT ==========');
    console.log(`Prompt length: ${prompt.length} characters`);

    // 5. Execute one model generation and await completion.
    const rawResponse = await runLlamaGeneration(
      prompt,
      TEMP_DIR
    );

    // 6. Extract assistant response.
    const assistantResponse = extractAssistantResponse(
      rawResponse
    );

    if (!assistantResponse || !assistantResponse.trim()) {
      throw new Error('Extracted assistant response is empty.');
    }

    // 7. Generate output path.
    const outputPath = generateOutputFilePath();

    // 8. Save complete assistant response.
    saveResponseToFile(
      assistantResponse,
      outputPath
    );

    console.log('\n====================================================');
    console.log(' GENERATION COMPLETED SUCCESSFULLY');
    console.log('====================================================');

    console.log('Model generation: Completed');
    console.log('Assistant response extraction: Completed');
    console.log('Response parsing: Not performed');
    console.log('Response schema validation: Not performed');
    console.log('Response content filtering: Not performed');
    console.log('Output file writing: Completed');

    console.log(`\nOutput: ${outputPath}`);

    return outputPath;

  } catch (error) {
    console.error('\n====================================================');
    console.error(' GENERATION FAILED');
    console.error('====================================================');

    console.error(error.stack || error.message);

    process.exitCode = 1;

    return null;
  }
}

// ============================================================================
// 12. EXECUTION
// ============================================================================

generateSemanticBlueprintAI();
