const fs = require('fs');
const path = require('path');

// Fallback error palette since it's referenced in roles but missing from colour-tokens.json palette
const fallbackErrorPalette = {
  "0": "hsl(0, 0%, 0%)",
  "10": "hsl(0, 100%, 20%)",
  "20": "hsl(0, 100%, 30%)",
  "30": "hsl(0, 85%, 40%)",
  "40": "hsl(0, 75%, 50%)",
  "50": "hsl(0, 85%, 60%)",
  "60": "hsl(0, 95%, 70%)",
  "70": "hsl(0, 95%, 80%)",
  "80": "hsl(0, 95%, 85%)",
  "90": "hsl(0, 95%, 93%)",
  "95": "hsl(0, 95%, 97%)",
  "99": "hsl(0, 95%, 99%)",
  "100": "hsl(0, 0%, 100%)"
};

// Paths to token files
const colourTokensPath = path.join(__dirname, 'colour-tokens.json');
const designTokensPath = path.join(__dirname, 'design-tokens.tokens.json');
const outputPath = path.join(__dirname, 'tokens.css');

// Resolve string references like "{color.palette.primary.100}" to "var(--color-palette-primary-100)"
function resolveColorValue(value) {
  if (typeof value === 'string' && value.startsWith('{') && value.endsWith('}')) {
    const tokenPath = value.slice(1, -1);
    const varName = '--' + tokenPath.replace(/\./g, '-');
    return `var(${varName})`;
  }
  return value;
}

function convertTokens() {
  try {
    // Read JSON files
    const colourTokens = JSON.parse(fs.readFileSync(colourTokensPath, 'utf8'));
    const designTokens = JSON.parse(fs.readFileSync(designTokensPath, 'utf8'));

    const cssContent = [];
    cssContent.push('/* ========================================================== */');
    cssContent.push('/* GENERATED DESIGN TOKENS CSS VARIABLES                     */');
    cssContent.push('/* ========================================================== */\n');

    cssContent.push(':root {');

    // 1. Color Primitives
    cssContent.push('  /* -------------------------------------------------------- */');
    cssContent.push('  /* Color Primitives (Internal use only - do not use directly) */');
    cssContent.push('  /* -------------------------------------------------------- */');

    // Process key colors
    if (colourTokens.color && colourTokens.color.key) {
      for (const [key, val] of Object.entries(colourTokens.color.key)) {
        cssContent.push(`  --color-key-${key}: ${resolveColorValue(val)};`);
      }
    }

    // Process palettes (ensure error is present)
    if (colourTokens.color && colourTokens.color.palette) {
      if (!colourTokens.color.palette.error) {
        colourTokens.color.palette.error = fallbackErrorPalette;
      }
      for (const [paletteName, shades] of Object.entries(colourTokens.color.palette)) {
        for (const [shade, val] of Object.entries(shades)) {
          cssContent.push(`  --color-palette-${paletteName}-${shade}: ${resolveColorValue(val)};`);
        }
      }
    }
    cssContent.push('');

    // 2. Color Roles - Light Mode (Default)
    cssContent.push('  /* -------------------------------------------------------- */');
    cssContent.push('  /* Color Roles (Light Mode / Default)                        */');
    cssContent.push('  /* -------------------------------------------------------- */');

    if (colourTokens.color && colourTokens.color.role && colourTokens.color.role.light) {
      for (const [roleName, val] of Object.entries(colourTokens.color.role.light)) {
        const kebabRoleName = roleName.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
        cssContent.push(`  --color-${kebabRoleName}: ${resolveColorValue(val)};`);
      }
    }
    cssContent.push('');

    // 3. Typography Variables
    cssContent.push('  /* -------------------------------------------------------- */');
    cssContent.push('  /* Typography Variables                                     */');
    cssContent.push('  /* -------------------------------------------------------- */');

    if (designTokens.typography) {
      for (const [category, variants] of Object.entries(designTokens.typography)) {
        const catClean = category.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
        
        for (const [variant, properties] of Object.entries(variants)) {
          const varClean = variant.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
          const baseName = catClean === varClean ? `typography-${catClean}` : `typography-${catClean}-${varClean}`;
          
          for (const [propName, propObj] of Object.entries(properties)) {
            if (propObj && typeof propObj === 'object' && 'value' in propObj) {
              const propClean = propName.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
              const cssVarName = `--${baseName}-${propClean}`;
              
              let val = propObj.value;
              // Format the value based on type and property
              if (propObj.type === 'dimension' || ['fontSize', 'lineHeight', 'letterSpacing', 'paragraphSpacing', 'paragraphIndent'].includes(propName)) {
                if (typeof val === 'number') {
                  val = `${val}px`;
                } else if (typeof val === 'string' && !isNaN(val)) {
                  val = `${val}px`;
                }
              } else if (propName === 'fontFamily') {
                if (typeof val === 'string' && !val.startsWith("'") && !val.startsWith('"')) {
                  val = `'${val}'`;
                }
              }
              
              cssContent.push(`  ${cssVarName}: ${val};`);
            }
          }
        }
      }
    }

    cssContent.push('}\n');

    // 4. Color Roles - Dark Mode (System preference)
    cssContent.push('/* ========================================================== */');
    cssContent.push('/* COLOR ROLES - DARK MODE (SYSTEM PREFERENCE)                 */');
    cssContent.push('/* ========================================================== */');
    cssContent.push('@media (prefers-color-scheme: dark) {');
    cssContent.push('  :root {');
    if (colourTokens.color && colourTokens.color.role && colourTokens.color.role.dark) {
      for (const [roleName, val] of Object.entries(colourTokens.color.role.dark)) {
        const kebabRoleName = roleName.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
        cssContent.push(`    --color-${kebabRoleName}: ${resolveColorValue(val)};`);
      }
    }
    cssContent.push('  }');
    cssContent.push('}\n');

    // 5. Color Roles - Dark Mode (Class/Attribute override)
    cssContent.push('/* ========================================================== */');
    cssContent.push('/* COLOR ROLES - DARK MODE (CLASS/ATTRIBUTE OVERRIDE)          */');
    cssContent.push('/* ========================================================== */');
    cssContent.push('[data-theme="dark"], .dark {');
    if (colourTokens.color && colourTokens.color.role && colourTokens.color.role.dark) {
      for (const [roleName, val] of Object.entries(colourTokens.color.role.dark)) {
        const kebabRoleName = roleName.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
        cssContent.push(`  --color-${kebabRoleName}: ${resolveColorValue(val)};`);
      }
    }
    cssContent.push('}\n');

    fs.writeFileSync(outputPath, cssContent.join('\n'), 'utf8');
    console.log(`Successfully generated CSS variables at: ${outputPath}`);
  } catch (error) {
    console.error('Error converting tokens:', error);
    process.exit(1);
  }
}

convertTokens();
