import java.io.File

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

// Versão igual à do programa do PC (package.json), passada pelo construir.mjs.
val versao = (project.findProperty("versao") as String?) ?: "1.0.0"
val codigo = versao.split(".").fold(0) { a, n -> a * 100 + n.toInt() }

// A chave fica fora do projeto (~/.jr-android): sem a mesma chave o celular não aceita atualizar o app.
val pastaChave = File(System.getProperty("user.home"), ".jr-android")

android {
    namespace = "br.com.jrcomunicacao.orcamentos"
    compileSdk = 34
    defaultConfig {
        applicationId = "br.com.jrcomunicacao.orcamentos"
        minSdk = 29
        targetSdk = 34
        versionCode = codigo
        versionName = versao
    }
    signingConfigs {
        create("jr") {
            storeFile = File(pastaChave, "jr-orcamentos.keystore")
            storePassword = File(pastaChave, "senha.txt").takeIf { it.exists() }?.readText()?.trim()
            keyAlias = "jr"
            keyPassword = storePassword
        }
    }
    buildTypes {
        debug {
            applicationIdSuffix = ".teste"
            resValue("string", "nome_app", "JR Teste")
            buildConfigField("boolean", "USB", "true")
        }
        release {
            resValue("string", "nome_app", "JR Orçamentos")
            buildConfigField("boolean", "USB", "false")
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"))
            signingConfig = signingConfigs.getByName("jr")
        }
        // Igual ao de verdade (otimizado, rápido), mas instala ao lado dele e acha o PC também pelo cabo USB.
        create("usb") {
            initWith(getByName("release"))
            applicationIdSuffix = ".teste"
            resValue("string", "nome_app", "JR Teste")
            buildConfigField("boolean", "USB", "true")
            matchingFallbacks += listOf("release")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
    buildFeatures { compose = true; buildConfig = true }
}

dependencies {
    val bom = platform("androidx.compose:compose-bom:2024.10.01")
    implementation(bom)
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-extended")
    implementation("androidx.compose.animation:animation")
    implementation("androidx.activity:activity-compose:1.9.3")
    implementation("androidx.navigation:navigation-compose:2.8.3")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.8.7")
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")
    // instala os perfis de desempenho do Compose já na instalação (sem ele as primeiras telas rodam mais lentas)
    implementation("androidx.profileinstaller:profileinstaller:1.4.1")
}
